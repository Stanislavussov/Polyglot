import {
  errorFields,
  featureContext,
  logEvent,
  newTraceId,
  type ProductFeature,
  runWithTrace,
  type TraceContext,
  traceChannel,
} from "@polyglot/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { isExtensionPath } from "./auth/extension-guard.js";
import { type RouteFeature, routeFeature } from "./route-features.js";
import type { WebServices } from "./services.js";

declare module "fastify" {
  interface FastifyRequest {
    trace: TraceContext | null;
    /** Set by a handler that had to answer 200 before it knew the outcome (a stream). */
    featureFailed: boolean;
  }
}

/** A screen reads its data again and again while it is open; one sitting is one use. */
const VISIT_MS = 30 * 60 * 1000;
/** Entries kept before the whole list of visits is dropped. */
const MAX_VISITS = 10_000;

/**
 * Opens a trace for every API request and counts what the learner used. The trace names the feature,
 * so every AI call under it, also one that outlives the reply, is counted for that feature.
 */
export function installFeatureTracking(app: FastifyInstance, services: WebServices): void {
  const visits = new Map<string, number>();

  const isNewVisit = (userId: number, feature: ProductFeature): boolean => {
    const key = `${userId}:${feature}`;
    const now = Date.now();
    const last = visits.get(key);
    if (last !== undefined && now - last < VISIT_MS) return false;
    if (visits.size >= MAX_VISITS) visits.clear();
    visits.set(key, now);
    return true;
  };

  const countUse = (request: FastifyRequest, route: RouteFeature, trace: TraceContext): void => {
    // The handler may have named it more precisely: a translation asked again is a clarification.
    const feature = trace.feature ?? route.feature;
    const { id: userId, subscriptionPlan: plan } = request.learner;
    if (route.count === "visit" && !isNewVisit(userId, feature)) return;
    const channel = runWithTrace(trace, traceChannel) ?? "web";
    services.productEventRepository
      .record({ userId, event: "feature.run", context: featureContext(channel, feature), plan })
      .catch((err: unknown) => logEvent("product_event.record_failed", { feature, ...errorFields(err) }, "warn"));
  };

  app.decorateRequest("trace", null);
  app.decorateRequest("featureFailed", false);

  // With `done`, not async: the rest of the request runs inside the call, and so inside the trace.
  app.addHook("preHandler", (request, _reply, done) => {
    if (!request.url.startsWith("/api/")) return done();
    const route = routeFeature(request.method, request.routeOptions.url);
    // Not set on public routes, and only the id on the live connection of an open page.
    const learner = request.learner as FastifyRequest["learner"] | undefined;
    request.trace = {
      traceId: newTraceId(),
      source: isExtensionPath(request.url) ? "extension.request" : "web.request",
      ...(learner && { userId: learner.id, plan: learner.subscriptionPlan }),
      ...(route && { feature: request.openedBy ?? route.feature }),
    };
    runWithTrace(request.trace, done);
  });

  app.addHook("onResponse", async (request, reply) => {
    const { trace } = request;
    if (!trace || reply.statusCode >= 400 || request.featureFailed) return;
    const route = routeFeature(request.method, request.routeOptions.url);
    if (route?.count) countUse(request, route, trace);
  });
}
