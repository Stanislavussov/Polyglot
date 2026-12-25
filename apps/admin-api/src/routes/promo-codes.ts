import { promoRepository, userRepository } from "@polyglot/adapter-db";
import {
  featureGrantSchema,
  prolongGrantSchema,
  promoCodeActiveSchema,
  promoCodeCreateSchema,
} from "@polyglot/admin-contracts";
import { PRODUCTION_BOT_USERNAME } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireRole } from "../plugins/auth.js";

const userParams = z.object({ id: z.coerce.number().int().positive() });
const grantParams = userParams.extend({ grantId: z.coerce.number().int().positive() });
const codeParams = z.object({ code: z.string().min(1).max(32) });

const endOfDay = (date: string) => new Date(`${date}T23:59:59.999Z`);

/** Read per request: the panel shows the links it was deployed with, and tests set their own. */
function linksFor(code: string): { web: string | null; bot: string } {
  const origin = process.env.WEB_APP_ORIGIN?.trim().replace(/\/+$/, "");
  const bot = process.env.WEB_BOT_USERNAME?.trim() || PRODUCTION_BOT_USERNAME;
  return { web: origin ? `${origin}/promo/${code}` : null, bot: `https://t.me/${bot}?start=promo_${code}` };
}

/** Promo codes and features opened by hand. Both give paid features away, so changing them is superadmin-only. */
export async function promoCodeRoutes(app: FastifyInstance) {
  const superadminOnly = { preHandler: requireRole("superadmin") };

  app.get("/promo-codes", async () =>
    (await promoRepository.listCodes(new Date())).map((code) => ({ ...code, links: linksFor(code.code) })),
  );

  app.post("/promo-codes", superadminOnly, async (request, reply) => {
    const { validUntil, ...input } = promoCodeCreateSchema.parse(request.body);
    const created = await promoRepository.createCode({
      ...input,
      validUntil: validUntil ? endOfDay(validUntil) : null,
    });
    if (!created) return reply.status(409).send({ error: "This code already exists" });
    return reply.status(201).send({ ...created, links: linksFor(created.code) });
  });

  app.put("/promo-codes/:code/active", superadminOnly, async (request, reply) => {
    const { code } = codeParams.parse(request.params);
    const { isActive } = promoCodeActiveSchema.parse(request.body);
    if (!(await promoRepository.setCodeActive(code, isActive))) {
      return reply.status(404).send({ error: "Code not found" });
    }
    return { success: true };
  });

  app.get("/users/:id/grants", async (request) => {
    const { id } = userParams.parse(request.params);
    return promoRepository.listOpenGrants(id, new Date());
  });

  app.post("/users/:id/grants", superadminOnly, async (request, reply) => {
    const { id } = userParams.parse(request.params);
    const grant = featureGrantSchema.parse(request.body);
    if (!(await userRepository.findById(id))) return reply.status(404).send({ error: "User not found" });
    const opened = await promoRepository.grantByHand(id, grant, new Date());
    if (!opened) {
      return reply.status(409).send({ error: "They already have this plan or a better one, so nothing was changed" });
    }
    return reply.status(201).send(opened);
  });

  app.put("/users/:id/grants/:grantId", superadminOnly, async (request, reply) => {
    const { id, grantId } = grantParams.parse(request.params);
    const { days } = prolongGrantSchema.parse(request.body);
    const grant = await promoRepository.prolongGrant(id, grantId, days, new Date());
    if (!grant) return reply.status(404).send({ error: "Access not found" });
    return grant;
  });

  app.delete("/users/:id/grants/:grantId", superadminOnly, async (request, reply) => {
    const { id, grantId } = grantParams.parse(request.params);
    if (!(await promoRepository.endGrant(id, grantId, new Date()))) {
      return reply.status(404).send({ error: "Access not found" });
    }
    return reply.status(204).send();
  });
}
