import { rateLimitPlanRepository, testAccountRepository } from "@polyglot/adapter-db";
import { subscriptionPlanSchema } from "@polyglot/admin-contracts";
import { type BotSignalPort, logEvent, makeTestAccountLink, startOnPlan, testAccountUrl } from "@polyglot/core";
import { createBotSignals } from "@polyglot/infra";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireRole } from "../plugins/auth.js";

const createSchema = z.object({
  ownerId: z.number().int().positive(),
  /** Left out: a newcomer, with the trial week that onboarding gives. */
  plan: subscriptionPlanSchema.optional(),
});
const paramsSchema = z.object({ id: z.coerce.number().int().positive() });

const webOrigin = () => process.env.WEB_APP_ORIGIN?.trim().replace(/\/+$/, "");
const NO_ORIGIN = { error: "WEB_APP_ORIGIN is not set, so there is no site to link to" };

/** Throwaway learners to test the site with; each is opened on any device by a one-time link. */
export async function testAccountRoutes(app: FastifyInstance, options: { signals?: BotSignalPort } = {}) {
  const signals = options.signals ?? createBotSignals(process.env.BOT_INTERNAL_URL);
  app.addHook("preHandler", requireRole("superadmin"));

  async function overview() {
    const origin = webOrigin();
    const [accounts, owners, plans] = await Promise.all([
      testAccountRepository.listAll(new Date()),
      testAccountRepository.listOwners(),
      rateLimitPlanRepository.findAll(),
    ]);
    return {
      owners,
      plans: plans.filter((plan) => plan.isActive).map(({ name, label }) => ({ name, label })),
      items: accounts.map(({ link, ...account }) => ({
        ...account,
        link: link && origin ? { url: testAccountUrl(origin, link.token), expiresAt: link.expiresAt } : null,
      })),
    };
  }

  async function giveLink(id: number): Promise<boolean> {
    const made = await makeTestAccountLink(testAccountRepository, id, new Date());
    if (made) signals.send("test-account-link");
    return made;
  }

  app.get("/test-accounts", overview);

  app.post("/test-accounts", async (request, reply) => {
    const { ownerId, plan } = createSchema.parse(request.body);
    if (!webOrigin()) return reply.status(400).send(NO_ORIGIN);
    const owners = await testAccountRepository.listOwners();
    if (!owners.some((owner) => owner.id === ownerId)) {
      return reply.status(400).send({ error: "This user no longer has the Admin role" });
    }
    if (plan && !(await rateLimitPlanRepository.findByName(plan))?.isActive) {
      return reply.status(400).send({ error: "Plan is not available" });
    }
    const { id } = await testAccountRepository.create(ownerId, plan ? startOnPlan(plan, new Date()) : undefined);
    await giveLink(id);
    logEvent("admin.test_account_created", { userId: ownerId, testUserId: id, plan: plan ?? "newcomer" });
    return reply.status(201).send(await overview());
  });

  app.post("/test-accounts/:id/link", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    if (!webOrigin()) return reply.status(400).send(NO_ORIGIN);
    if (!(await giveLink(id))) return reply.status(404).send({ error: "This test account is already deleted" });
    return overview();
  });

  app.delete("/test-accounts/:id", async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    const outcome = await testAccountRepository.remove(id);
    if (outcome === "missing") return reply.status(404).send({ error: "This test account is already deleted" });
    if (outcome === "paid") {
      return reply.status(409).send({ error: "This account holds a payment, so it cannot be deleted" });
    }
    return overview();
  });

  app.delete("/test-accounts", async () => {
    await testAccountRepository.removeAll();
    return overview();
  });
}
