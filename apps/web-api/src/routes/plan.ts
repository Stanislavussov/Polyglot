import {
  ALL_FEATURES,
  decidePurchase,
  defaultFeatureAccess,
  isTrial,
  logEvent,
  purchasableLadder,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebApiConfig } from "../config.js";
import type { WebServices } from "../services.js";

const FREE_PLAN = "free";

const checkoutBody = z.object({ plan: z.string().min(1).max(50) });
const renewalBody = z.object({ on: z.boolean() });
const withdrawBody = z.object({
  paymentId: z.number().int().positive(),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().max(254).pipe(z.email()),
});
const settleBody = z.object({ chargeId: z.string().min(1).max(100) });
const notifyBody = z.object({ transId: z.string().min(1).max(100), refId: z.string().min(1).max(100).optional() });

/**
 * The plan screen: the learner's plan, the admin-owned catalog, and — when the
 * shop has a card provider — a web checkout onto the same ledger the bot sells
 * on. Without one, the page links to the bot's plan screen instead.
 */
export function planRoutes(
  app: FastifyInstance,
  services: WebServices,
  config: Pick<WebApiConfig, "botUsername" | "appOrigin">,
): void {
  app.get("/api/plan", async (request) => {
    const user = request.learner;
    const access = services.featureAccess ?? defaultFeatureAccess;
    const [catalog, active, granted, grants, quickLookup] = await Promise.all([
      services.settings.getPlanLimits(),
      services.subscriptionRepository?.findActiveByUser(user.id) ?? null,
      access.listFeatures(user),
      services.promoRepository.listOpenGrants(user.id, new Date()),
      services.settings.getQuickLookupConfig(),
    ]);
    const current = catalog.find((plan) => plan.name === user.subscriptionPlan);

    // Every tier side by side, as a price page reads: Free, then the ladder on sale,
    // then the learner's own plan when it is none of those (an internal plan).
    const free = catalog.find((plan) => plan.name === FREE_PLAN && plan.isActive);
    const tiers = [...(free ? [free] : []), ...purchasableLadder(catalog)];
    if (current && !tiers.some((plan) => plan.name === current.name)) tiers.push(current);

    const checkout = services.hostedCheckout;
    const plans = await Promise.all(
      tiers.map(async (plan) => {
        const features = await access.listPlanFeatures(plan.name);
        const buyable = decidePurchase(catalog, user.subscriptionPlan, active, plan.name).ok;
        const quote = buyable ? await checkout?.quote(user.id, plan.name) : null;
        return {
          name: plan.name,
          label: plan.label,
          priceUsdCents: plan.name === FREE_PLAN ? 0 : plan.priceUsdCents,
          translationLimit: plan.translationLimit,
          video: plan.videoWindow !== "none" && plan.videoLimit !== 0 && features.has("videos"),
          features: ALL_FEATURES.filter((key) => features.has(key)),
          /** Quick translations a day in the browser extension; null = no plan limit. */
          extensionDaily: quickLookup.dailyByPlan[plan.name] === undefined ? 0 : quickLookup.dailyByPlan[plan.name],
          current: plan.name === user.subscriptionPlan,
          buyable,
          /** What moving here costs now, when the paid days left on another plan are taken off; null = the full price. */
          upgrade: quote?.creditMinor ? { creditCents: quote.creditMinor, payNowCents: quote.payNowMinor } : null,
        };
      }),
    );

    const withdrawable = (await checkout?.withdrawable(user.id)) ?? [];
    const renews = checkout?.renewalOf(active) ?? null;
    const renewalPrice = renews !== null && active ? await checkout?.renewalPrice(active) : null;
    return {
      current: {
        name: user.subscriptionPlan,
        label: current?.label ?? user.subscriptionPlan,
        translationLimit: current?.translationLimit ?? null,
        features: ALL_FEATURES.filter((key) => granted.has(key)),
        periodEnd: active?.currentPeriodEnd.toISOString() ?? null,
        trial: active ? isTrial(active) : false,
        /** null = nothing will be charged, so there is nothing to switch. */
        renews,
        renewalPriceCents: renewalPrice?.amountMinor ?? null,
      },
      /** Opened for this person on top of the plan. A given plan is `current` itself, with its end. */
      personal: grants
        .filter(({ plan }) => plan === null)
        .map(({ features, limits, expiresAt }) => ({
          features,
          limits,
          expiresAt: expiresAt?.toISOString() ?? null,
        })),
      plans,
      /** Purchases of the last 14 days: the law wants the way out offered here for as long as it is open. */
      withdrawable: withdrawable.map((offer) => ({
        paymentId: offer.paymentId,
        planLabel: catalog.find((plan) => plan.name === offer.plan)?.label ?? offer.plan,
        amountMinor: offer.amountMinor,
        order: offer.chargeId,
        paidAt: offer.paidAt.toISOString(),
        until: offer.until.toISOString(),
        email: offer.email,
      })),
      checkout: Boolean(checkout),
      recurring: checkout?.renews ?? false,
      upgradeUrl: `https://t.me/${config.botUsername}?start=plan`,
    };
  });

  app.post("/api/plan/checkout", async (request, reply) => {
    const checkout = services.hostedCheckout;
    if (!checkout) return reply.status(503).send({ code: "checkout_closed" });
    const parsed = checkoutBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const user = request.learner;
    const [catalog, active, settings] = await Promise.all([
      services.settings.getPlanLimits(),
      services.subscriptionRepository?.findActiveByUser(user.id) ?? null,
      services.userRepository.getSettings(user.id),
    ]);
    const decision = decidePurchase(catalog, user.subscriptionPlan, active, parsed.data.plan);
    if (!decision.ok) {
      return reply.status(409).send({ code: decision.reason });
    }
    const started = await checkout.start({
      userId: user.id,
      plan: decision.plan.name,
      label: `Polyglot ${decision.plan.label}`,
      // Comgate substitutes ${id} with its transaction id on the way back.
      returnUrl: `${config.appOrigin}/plan?charge=\${id}`,
      ...(settings?.interfaceLang && { lang: settings.interfaceLang }),
    });
    if (!started.ok) return reply.status(409).send({ code: "not_for_sale" });
    logEvent("payment.checkout_started", { userId: user.id, plan: decision.plan.name, provider: checkout.provider });
    return { url: started.url };
  });

  app.post("/api/plan/renewal", async (request, reply) => {
    const checkout = services.hostedCheckout;
    if (!checkout) return reply.status(503).send({ code: "checkout_closed" });
    const parsed = renewalBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const switched = await checkout.setRenewal(request.learner.id, parsed.data.on);
    if (!switched) return reply.status(409).send({ code: "no_renewal" });
    return { renews: parsed.data.on };
  });

  // The second, confirming button of a withdrawal. The page builds the same sentence the letter quotes.
  app.post("/api/plan/withdraw", async (request, reply) => {
    const checkout = services.hostedCheckout;
    if (!checkout) return reply.status(503).send({ code: "checkout_closed" });
    const parsed = withdrawBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const userId = request.learner.id;
    const settings = await services.userRepository.getSettings(userId);
    const withdrawal = await checkout.withdraw({ userId, ...parsed.data, lang: settings?.interfaceLang ?? "en" });
    if (!withdrawal) return reply.status(409).send({ code: "not_withdrawable" });
    return { receivedAt: withdrawal.createdAt.toISOString() };
  });

  // The return from the checkout page. The notification usually arrives first;
  // settling here too means the page shows the new plan even when it is late.
  app.post("/api/plan/settle", async (request, reply) => {
    const checkout = services.hostedCheckout;
    if (!checkout) return reply.status(503).send({ code: "checkout_closed" });
    const parsed = settleBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    return { outcome: await checkout.settle(parsed.data.chargeId) };
  });

  app.register(async (scope) => {
    // Comgate sends JSON or a form, by the shop's settings. Only this route takes a form: a page of another site can
    // post one without the browser asking first.
    scope.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_request, body, done) =>
      done(null, Object.fromEntries(new URLSearchParams(String(body)))),
    );
    scope.post("/api/payments/comgate/notify", async (request, reply) => {
      const checkout = services.hostedCheckout;
      if (!checkout) return reply.status(503).send({ code: "checkout_closed" });
      const parsed = notifyBody.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
      // A thrown settle answers 500, so Comgate resends; any answered outcome is final for this notice.
      const outcome = await checkout.settle(parsed.data.transId, parsed.data.refId);
      logEvent("payment.notified", { provider: checkout.provider, outcome });
      return reply.status(200).send({ ok: true });
    });
  });
}
