import { isGroupedFeatureId } from "@polyglot/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { routeFeature } from "./route-features.js";
import { featureLocked, hasFeature } from "./routes/learn-shared.js";
import type { WebServices } from "./services.js";

/**
 * Closes every route of a game or an activity to whoever does not have it. One place for all of them: each route already
 * says which feature it is, so a feature moved in the admin panel closes whole, and a new route cannot forget to ask.
 */
export function installFeatureGuard(app: FastifyInstance, services: WebServices): void {
  app.addHook("preHandler", async (request, reply) => {
    const feature = routeFeature(request.method, request.routeOptions.url)?.feature;
    if (!isGroupedFeatureId(feature)) return;
    const learner = request.learner as FastifyRequest["learner"] | undefined;
    if (learner && !(await hasFeature(services, learner, feature))) return featureLocked(reply, feature);
  });
}
