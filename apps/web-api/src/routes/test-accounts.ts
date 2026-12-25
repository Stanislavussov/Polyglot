import { canUseTestAccounts, createTestAccounts, logEvent } from "@polyglot/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { SessionClaims } from "../auth/session.js";
import { sessionCookie, sessionToken } from "../auth/session-cookie.js";
import type { WebServices } from "../services.js";

const linkBody = z.object({ token: z.string().min(1).max(64) });
const params = z.object({ id: z.coerce.number().int().positive() });

/**
 * An admin switches this browser to a throwaway learner and back. The way back is a claim inside the
 * signed session, so only the browser that left the admin's account can return to it. A link from the admin panel
 * opens the same accounts on any device.
 */
export function testAccountRoutes(app: FastifyInstance, services: WebServices, production: boolean): void {
  const tests = createTestAccounts({ accounts: services.testAccountRepository, users: services.userRepository });

  const switchTo = (reply: FastifyReply, userId: number, owner?: number) =>
    reply.header("set-cookie", sessionCookie(app.jwt.sign({ sub: userId, ...(owner && { owner }) }), production));

  const adminOnly = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!canUseTestAccounts(request.learner)) return reply.status(403).send({ code: "forbidden" });
  };

  app.get("/api/test-accounts", { preHandler: adminOnly }, async (request) => ({
    items: await tests.list(request.learner),
  }));

  app.post("/api/test-accounts", { preHandler: adminOnly }, async (request, reply) => {
    const { id } = await tests.create(request.learner);
    logEvent("web.test_account_created", { userId: request.learner.id, testUserId: id });
    switchTo(reply, id, request.learner.id);
    return { id };
  });

  app.post("/api/test-accounts/:id/open", { preHandler: adminOnly }, async (request, reply) => {
    const parsed = params.safeParse(request.params);
    const user = parsed.success ? await tests.open(parsed.data.id, request.learner) : null;
    if (!user) return reply.status(404).send({ code: "not_found" });
    switchTo(reply, user.id, request.learner.id);
    return { id: user.id };
  });

  app.delete("/api/test-accounts/:id", { preHandler: adminOnly }, async (request, reply) => {
    const parsed = params.safeParse(request.params);
    const outcome = parsed.success ? await tests.remove(parsed.data.id, request.learner) : "missing";
    if (outcome === "missing") return reply.status(404).send({ code: "not_found" });
    if (outcome === "paid") return reply.status(409).send({ code: "paid" });
    return reply.status(204).send();
  });

  app.post("/api/test-accounts/leave", async (request, reply) => {
    const owner = request.testOwnerId === null ? null : await tests.owner(request.testOwnerId);
    if (!owner) return reply.status(403).send({ code: "forbidden" });
    switchTo(reply, owner.id);
    return { id: owner.id };
  });

  /** The admin this browser is signed in as, directly or behind an open test account. */
  async function adminHere(request: FastifyRequest) {
    const token = sessionToken(request, production);
    if (!token) return null;
    try {
      const claims = app.jwt.verify<SessionClaims>(token);
      const admin = await tests.owner(claims.owner ?? claims.sub);
      return admin && { id: admin.id, inTest: claims.owner !== undefined };
    } catch {
      return null;
    }
  }

  const linkLimit = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };
  app.post("/api/auth/test-link", linkLimit, async (request, reply) => {
    const parsed = linkBody.safeParse(request.body);
    const id = parsed.success ? await services.testAccountRepository.takeLink(parsed.data.token, new Date()) : null;
    if (id === null) return reply.status(404).send({ code: "not_found" });
    const admin = await adminHere(request);
    switchTo(reply, id, admin?.id);
    logEvent("web.test_link_opened", { testUserId: id });
    return { id, leaves: admin === null ? "other" : admin.inTest ? "test" : "admin" };
  });
}
