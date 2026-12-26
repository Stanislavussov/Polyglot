import type {
  ChargeState,
  ChargeStatus,
  HostedCheckout,
  HostedCheckoutRequest,
  HostedPaymentProvider,
} from "@polyglot/core";

/** Comgate REST v2.0 — https://apidoc.comgate.cz/en/api/rest/ */
export const COMGATE_PROVIDER = "comgate";
const COMGATE_BASE_URL = "https://payments.comgate.cz/v2.0";
// Comgate rejects a label outside 1–16 characters.
const LABEL_MAX = 16;
// Comgate's documented `lang` set; without `lang` it shows Czech, and an unlisted code is refused.
const CHECKOUT_LANGS = new Set(
  "bg cs da de el en es et fi fr hr hu it lt lv nl no pl pt ro ru sl sk sv uk vi".split(" "),
);

export interface ComgateConfig {
  merchant: string;
  secret: string;
  /** Test payments on the live host; needs the Tester role in the client portal. */
  test: boolean;
  /** Off until Comgate support enables recurring payments for the shop. */
  recurring: boolean;
  /** REST v2.0 root; a local sandbox in development, Comgate itself otherwise. */
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface ComgateReply {
  code: number;
  message?: string;
  transId?: string;
  redirect?: string;
  status?: string;
  refId?: string;
  price?: string | number;
  curr?: string;
  email?: string;
}

/** Comgate answered, with a non-zero code — a refusal, unlike a network failure. */
export class ComgateError extends Error {
  constructor(
    readonly path: string,
    readonly code: number,
    message = "",
  ) {
    super(`comgate ${path}: code ${code} ${message}`.trim());
  }
}

/**
 * Answers to a renewal that mean "this card was not charged": the method cannot repeat (1317), no saved card (1318),
 * a problem at the bank (1319), and 1500, which Comgate uses for an unpaid charge and for its own error alike and
 * advises to repeat up to five times. Every other code is a fault of theirs or of our keys, never the customer's.
 */
const REFUSED_RENEWAL = new Set([1317, 1318, 1319, 1500]);

const STATUS: Record<string, ChargeStatus> = {
  PAID: "paid",
  CANCELLED: "failed",
  PENDING: "pending",
  // Card held, not captured — we never request pre-authorisation, so this is not money yet.
  AUTHORIZED: "pending",
};

export function createComgateProvider(config: ComgateConfig): HostedPaymentProvider {
  const http = config.fetch ?? fetch;
  const baseUrl = (config.baseUrl ?? COMGATE_BASE_URL).replace(/\/$/, "");
  const auth = `Basic ${Buffer.from(`${config.merchant}:${config.secret}`).toString("base64")}`;

  async function call(method: "GET" | "POST", path: string, body?: object): Promise<ComgateReply> {
    const response = await http(`${baseUrl}${path}`, {
      method,
      headers: { authorization: auth, accept: "application/json", "content-type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    // A refund is answered with an empty 204.
    if (response.status === 204) return { code: 0 };
    const reply = (await response.json()) as ComgateReply;
    if (reply.code !== 0) throw new ComgateError(path, reply.code, reply.message);
    return reply;
  }

  async function fetchCharge(chargeId: string): Promise<ChargeState> {
    const reply = await call("GET", `/payment/transId/${encodeURIComponent(chargeId)}.json`);
    return {
      status: STATUS[reply.status ?? ""] ?? "pending",
      ...(reply.price !== undefined &&
        reply.curr && { price: { amountMinor: Number(reply.price), currency: reply.curr } }),
      ...(reply.refId && { orderId: reply.refId }),
      ...(reply.email?.includes("@") && { email: reply.email }),
    };
  }

  return {
    name: COMGATE_PROVIDER,
    renews: config.recurring,
    fetchCharge,

    async createCheckout(request: HostedCheckoutRequest): Promise<HostedCheckout> {
      const back = request.returnUrl;
      const reply = await call("POST", "/payment.json", {
        price: request.price.amountMinor,
        curr: request.price.currency,
        label: request.label.slice(0, LABEL_MAX),
        refId: request.orderId,
        method: "ALL",
        country: "ALL",
        lang: request.lang && CHECKOUT_LANGS.has(request.lang) ? request.lang : "en",
        test: config.test,
        initRecurring: request.recurring && config.recurring,
        url_paid: back,
        url_cancelled: back,
        url_pending: back,
        ...(request.email && { email: request.email }),
      });
      if (!reply.transId || !reply.redirect) throw new Error("comgate /payment.json: no transId or redirect");
      return { chargeId: reply.transId, redirectUrl: reply.redirect };
    },

    async chargeRenewal(initialChargeId, request) {
      if (!config.recurring) return null;
      try {
        const { transId } = await call("POST", "/recurring.json", {
          initRecurringId: initialChargeId,
          price: request.price.amountMinor,
          curr: request.price.currency,
          label: request.label.slice(0, LABEL_MAX),
          refId: request.orderId,
          test: config.test,
        });
        if (!transId) throw new Error("comgate /recurring.json: accepted without a transId");
        return { chargeId: transId };
      } catch (error) {
        if (error instanceof ComgateError && REFUSED_RENEWAL.has(error.code)) return null;
        throw error;
      }
    },

    async refund(chargeId, price) {
      await call("POST", "/refund.json", { transId: chargeId, amount: price.amountMinor, test: config.test });
    },
  };
}

const ON = new Set(["on", "true", "1", "yes"]);

/** The one Comgate wiring every app uses; null while the shop has no credentials. */
export function comgateFromEnv(env: NodeJS.ProcessEnv, http?: typeof fetch): HostedPaymentProvider | null {
  const merchant = env.COMGATE_MERCHANT?.trim();
  const secret = env.COMGATE_SECRET?.trim();
  if (!merchant || !secret) return null;
  const flag = (name: string) => ON.has(env[name]?.trim().toLowerCase() ?? "");
  return createComgateProvider({
    merchant,
    secret,
    test: flag("COMGATE_TEST"),
    recurring: flag("COMGATE_RECURRING"),
    ...(env.COMGATE_BASE_URL?.trim() && { baseUrl: env.COMGATE_BASE_URL.trim() }),
    ...(http && { fetch: http }),
  });
}
