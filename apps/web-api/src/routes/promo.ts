import {
  activatePromo,
  defaultFeatureAccess,
  describeEnding,
  type PromoOutcome,
  type PromoPreview,
  previewPromo,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

const codeBody = z.object({ code: z.string().min(1).max(100) });
// Codes can be short words, so nobody may try many of them.
const perMinute = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

/** What the website says about access that is about to end, or null. Only people the bot could not tell have one. */
export async function siteNotice(services: WebServices, user: User) {
  const now = new Date();
  const grant = await services.promoRepository.findSiteNotice(user.id, now);
  if (!grant?.expiresAt) return null;
  const ending = await describeEnding(
    {
      promo: services.promoRepository,
      featureAccess: services.featureAccess ?? defaultFeatureAccess,
      settings: services.settings,
      productEvents: services.productEventRepository,
    },
    user,
    { ...grant, expiresAt: grant.expiresAt },
    now,
  );
  // They may have bought the plan since: then nothing ends for them.
  return ending.features.length > 0 ? ending : null;
}

export function promoRoutes(app: FastifyInstance, services: WebServices): void {
  const deps = {
    promo: services.promoRepository,
    featureAccess: services.featureAccess ?? defaultFeatureAccess,
    ...(services.subscriptionRepository && { subscriptions: services.subscriptionRepository }),
  };

  // Every answer is 200: "this code has run out" is what the page shows, not a failure of the request.
  const route = (path: string, answer: (user: User, code: string) => Promise<PromoPreview | PromoOutcome>) =>
    app.post(path, perMinute, async (request, reply) => {
      const parsed = codeBody.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
      return answer(request.learner, parsed.data.code);
    });
  route("/api/promo/check", (user, code) => previewPromo(deps, user, code));
  route("/api/promo/activate", (user, code) => activatePromo(deps, user, code, "web"));

  app.post("/api/promo/notice/dismiss", async (request, reply) => {
    await services.promoRepository.dismissSiteNotice(request.learner.id);
    return reply.status(204).send();
  });
}
