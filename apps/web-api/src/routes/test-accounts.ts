import { canUseTestAccounts, createTestAccounts, logEvent } from "@polyglot/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { sessionCookie } from "../auth/session-cookie.js";
import type { WebServices } from "../services.js";

const params = z.object({ id: z.coerce.number().int().positive() });

/**
 * An admin switches this browser to a throwaway learner and back. The way back is a claim inside the
 * signed session, so only the browser that left the admin's account can return to it.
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
}
