import { isGroupedFeatureId, isSwitchedOff } from "@polyglot/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { type RouteFeature, routeFeature } from "./route-features.js";
import { featureLocked, hasFeature } from "./routes/learn-shared.js";
import type { WebServices } from "./services.js";

declare module "fastify" {
  interface FastifyRequest {
    /** The feature that let the learner in where the route's own did not: the use is counted under it. */
    openedBy: RouteFeature["or"] | null;
  }
}

const SIGN_IN_ROUTE = /^\/api\/auth\/(?:link\/)?(google|passkey)(?:\/|$)/;

/**
 * Closes every route of a game or an activity to whoever does not have it. One place for all of them: each route already
 * says which feature it is, so a feature moved in the admin panel closes whole, and a new route cannot forget to ask.
 * A way to sign in that is switched off closes here too, for adding it to an account as well.
 */
export function installFeatureGuard(app: FastifyInstance, services: WebServices): void {
  app.decorateRequest("openedBy", null);
  app.addHook("preHandler", async (request, reply) => {
    const signIn = SIGN_IN_ROUTE.exec(request.routeOptions.url ?? "")?.[1];
    if (signIn) {
      if (isSwitchedOff(await services.settings.getFeatureGroups(), signIn)) {
        return reply.status(403).send({ code: "sign_in_off" });
      }
      return;
    }
    const route = routeFeature(request.method, request.routeOptions.url);
    const feature = route?.feature;
    if (!isGroupedFeatureId(feature)) return;
    const learner = request.learner as FastifyRequest["learner"] | undefined;
    if (!learner || (await hasFeature(services, learner, feature))) return;
    if (!route?.or || !(await hasFeature(services, learner, route.or))) return featureLocked(reply, feature);
    request.openedBy = route.or;
  });
}
