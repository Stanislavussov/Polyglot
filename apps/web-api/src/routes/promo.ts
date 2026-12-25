import {
  activatePromo,
  defaultFeatureAccess,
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

export function promoRoutes(app: FastifyInstance, services: WebServices): void {
  const deps = {
    promo: services.promoRepository,
    featureAccess: services.featureAccess ?? defaultFeatureAccess,
    settings: services.settings,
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
}
