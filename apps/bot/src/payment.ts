import {
  paymentRepository,
  settingsAdapter,
  subscriptionRepository,
  userRepository,
  withdrawalRepository,
} from "@polyglot/adapter-db";
import { createPublishedTerms, mailboxMailFromEnv } from "@polyglot/adapter-mail";
import { COMGATE_PROVIDER, comgateFromEnv } from "@polyglot/adapter-payments";
import {
  catalogPrice,
  createHostedSales,
  errorFields,
  type HostedSales,
  type HostedSalesDeps,
  logEvent,
  type PaymentPort,
  planLabels,
  routeRenewalsByProvider,
  type SettingsPort,
} from "@polyglot/core";

/**
 * Mock payment adapter — checkout always succeeds, renewals are always "paid".
 * Lets the full upgrade → activate → renewal flow run end-to-end today.
 * The real provider (Mollie) becomes a drop-in replacement behind PaymentPort.
 */
export const mockPaymentAdapter: PaymentPort = {
  async createCheckout() {
    return { ok: true };
  },

  async verifyRenewal(subscription) {
    const periodEnd = new Date(subscription.currentPeriodEnd);
    periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    return { paid: true, periodEnd };
  },
};

/** Nothing can be bought and nothing is renewed: a row runs out at its period end. */
const closedPaymentAdapter: PaymentPort = {
  async createCheckout() {
    return { ok: false };
  },

  async verifyRenewal() {
    return { paid: false };
  },
};

const ENABLE_VALUES = new Set(["on", "true", "1", "yes"]);

// Opt-in, never opt-out: the mock hands out paid plans for free, so a missing or
// misspelled MOCK_PAYMENTS must leave production closed rather than open.
function isMockPaymentsEnabled(raw: string | undefined): boolean {
  return raw !== undefined && ENABLE_VALUES.has(raw.trim().toLowerCase());
}

/** The checkout a user may buy through — undefined while buying is closed. */
export function purchasePaymentPort(raw = process.env.MOCK_PAYMENTS): PaymentPort | undefined {
  return isMockPaymentsEnabled(raw) ? mockPaymentAdapter : undefined;
}

/** Card sales as the sweeps need them: the renewals, their receipts, and what the web server left undone. */
function cardSales(
  env: NodeJS.ProcessEnv,
  settings: Pick<SettingsPort, "getPlanLimits">,
  post: Partial<Pick<HostedSalesDeps, "mail" | "documents">> = {},
): HostedSales | null {
  const provider = comgateFromEnv(env);
  if (!provider) return null;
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

/** A refund can stay refused for days, until a person tops the shop's balance up: no need to ask every minute. */
const FOLLOW_UP_EVERY_MS = 30 * 60 * 1000;

/** Refunds the gateway did not accept and letters that did not go out, tried again while the database is awake. */
export function createSalesFollowUp(
  sales: Pick<HostedSales, "finishOpenWork"> | null = cardSales(process.env, settingsAdapter),
): () => Promise<void> {
  let nextAt = 0;
  return async () => {
    if (Date.now() < nextAt) return;
    nextAt = Date.now() + FOLLOW_UP_EVERY_MS;
    try {
      await sales?.finishOpenWork();
    } catch (error) {
      logEvent("payment.follow_up_failed", errorFields(error), "error");
    }
  };
}

/**
 * What the renewal sweep asks. The sweep runs here for every channel, so a card
 * subscription bought on the web is charged by the web's provider; closed stops
 * renewing subscriptions the mock granted.
 */
export function renewalPaymentPort(
  raw = process.env.MOCK_PAYMENTS,
  env = process.env,
  settings: Pick<SettingsPort, "getPlanLimits"> = settingsAdapter,
  post: Partial<Pick<HostedSalesDeps, "mail" | "documents">> = {},
): PaymentPort {
  // Only a mock-sold row may meet the mock: it answers "paid" to anything it is asked.
  const routes: Record<string, Pick<PaymentPort, "verifyRenewal">> = {
    mock: purchasePaymentPort(raw) ?? closedPaymentAdapter,
  };
  const sales = cardSales(env, settings, post);
  if (!sales) {
    // Someone paid by card and this process cannot charge it: a lost key is our fault, so it must not end their plan.
    routes[COMGATE_PROVIDER] = {
      verifyRenewal: async () => {
        throw new Error("Comgate is not configured: COMGATE_MERCHANT or COMGATE_SECRET is empty");
      },
    };
  } else {
    routes[sales.provider] = sales;
  }
  return routeRenewalsByProvider(routes, closedPaymentAdapter);
}
