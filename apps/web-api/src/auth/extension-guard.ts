import { errorFields, logEvent } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";
import { readExtensionToken } from "./extension-token.js";

declare module "fastify" {
  interface FastifyRequest {
    extensionConnectionId: number;
  }
}

/** Everything the extension may call. Its token opens nothing outside this prefix, and a session cookie nothing inside. */
const EXTENSION_PREFIX = "/api/ext/";
export const EXTENSION_TOKEN_PATH = `${EXTENSION_PREFIX}token`;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isExtensionPath(url: string): boolean {
  return url.startsWith(EXTENSION_PREFIX);
}

/**
 * Registered before the rate limit, so a 429 is readable by the extension too. Any origin may
 * call: an extension's origin differs per browser and install, and there is no cookie to abuse —
 * without the bearer token these routes answer 401.
 */
export function installExtensionCors(app: FastifyInstance): void {
  app.addHook("onRequest", async (request, reply) => {
    if (!isExtensionPath(request.url)) return;
    reply.header("access-control-allow-origin", "*");
    if (request.method !== "OPTIONS") return;
    return reply
      .header("access-control-allow-headers", "authorization, content-type")
      .header("access-control-allow-methods", "POST")
      .header("access-control-max-age", "86400")
      .status(204)
      .send();
  });
}

export function installExtensionGuard(app: FastifyInstance, services: WebServices, secret: string): void {
  app.addHook("preHandler", async (request, reply) => {
    if (!isExtensionPath(request.url) || request.url.split("?")[0] === EXTENSION_TOKEN_PATH) return;
    const claims = readExtensionToken(secret, request.headers.authorization);
    const connection = claims ? await services.extensionConnectionRepository.findById(claims.connectionId) : null;
    if (!connection || connection.userId !== claims?.userId) {
      return reply.status(401).send({ code: "unauthorized" });
    }
    const user = await services.userRepository.findById(connection.userId);
    if (!user?.isActive) return reply.status(401).send({ code: "unauthorized" });
    request.learner = user;
    request.extensionConnectionId = connection.id;
    // Once a day is enough for "last used", and keeps a lookup free of an extra write.
    if (Date.now() - connection.lastUsedAt.getTime() > DAY_MS) {
      services.extensionConnectionRepository.touch(connection.id).catch((err: unknown) => {
        logEvent("extension.touch_failed", errorFields(err), "warn");
      });
    }
  });
}
