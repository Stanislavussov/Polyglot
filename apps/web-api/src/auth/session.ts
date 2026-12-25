import type { User } from "@polyglot/core";
import { LEARNER_PLAN_HEADER } from "@polyglot/core/web-release";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { WebServices } from "../services.js";
import { isExtensionPath } from "./extension-guard.js";
import { SESSION_TTL_SECONDS, sessionCookie, sessionToken } from "./session-cookie.js";

declare module "fastify" {
  interface FastifyRequest {
    learner: User;
    /** The one thing known on {@link NO_DATABASE_PATHS}; `learner` is not set there. */
    learnerId: number;
    /** The admin behind a test account opened in this browser; null in every other session. */
    testOwnerId: number | null;
  }
}

export interface SessionClaims {
  sub: number;
  /** Set while an admin is in a test account: whose account to go back to. */
  owner?: number;
  /** Seconds since the epoch, set by the signer. */
  iat?: number;
}

/**
 * Past half its life a session is re-issued on use: a learner who opens the app at
 * least every few days stays signed in, one who left for a week signs in again.
 */
export function needsRenewal(claims: SessionClaims, nowSeconds: number): boolean {
  return claims.iat === undefined || nowSeconds - claims.iat > SESSION_TTL_SECONDS / 2;
}

/** Server-to-server payment notifications: no cookie, no Origin. */
export const PAYMENT_NOTIFY_PATHS: ReadonlySet<string> = new Set(["/api/payments/comgate/notify"]);

const PUBLIC_PATHS = new Set([
  "/livez",
  "/api/auth/config",
  "/api/auth/telegram",
  "/api/auth/telegram/claim",
  "/api/auth/google",
  "/api/auth/passkey/request",
  "/api/auth/passkey",
  "/api/auth/passkey/new/request",
  "/api/auth/passkey/new",
  "/api/auth/dev",
  "/api/auth/test-link",
  "/api/auth/logout",
  ...PAYMENT_NOTIFY_PATHS,
]);

/** Held by every open page: the signed token is enough, a look at the user row on each connection would wake Neon. */
const NO_DATABASE_PATHS: ReadonlySet<string> = new Set(["/api/friends/live"]);

/**
 * Every /api request outside the login routes needs a signed session AND a live
 * user row. The token carries only the user id: plan, role and credits are read
 * from the row on each request, so a plan change or a deactivation takes effect
 * immediately instead of when the 7-day token expires.
 */
export function installSessionGuard(app: FastifyInstance, services: WebServices, production: boolean): void {
  app.addHook("preHandler", async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url.split("?")[0] ?? "";
    if (!path.startsWith("/api/") || PUBLIC_PATHS.has(path)) return;
    // Bearer token only, checked by the extension guard: a cookie must not open these.
    if (isExtensionPath(path)) return;

    const token = sessionToken(request, production);
    if (!token) return reply.status(401).send({ code: "unauthorized" });
    let claims: SessionClaims;
    try {
      claims = app.jwt.verify<SessionClaims>(token);
    } catch {
      return reply.status(401).send({ code: "unauthorized" });
    }
    request.learnerId = claims.sub;
    if (NO_DATABASE_PATHS.has(path)) return;
    const user = await services.userRepository.findById(claims.sub);
    if (!user?.isActive) return reply.status(401).send({ code: "unauthorized" });
    request.learner = user;
    request.testOwnerId = claims.owner ?? null;
    reply.header(LEARNER_PLAN_HEADER, encodeURIComponent(user.subscriptionPlan));
    if (needsRenewal(claims, Math.floor(Date.now() / 1000))) {
      reply.header(
        "set-cookie",
        sessionCookie(app.jwt.sign({ sub: user.id, ...(claims.owner && { owner: claims.owner }) }), production),
      );
    }
  });
}
