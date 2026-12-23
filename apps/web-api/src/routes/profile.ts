import { MONSTER_PART_NAMES, MONSTER_PARTS, type Monster, saveLearnerProfile } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

const monsterBody = z.strictObject(
  Object.fromEntries(MONSTER_PART_NAMES.map((part) => [part, z.enum(MONSTER_PARTS[part])])),
);
const profileBody = z.object({ nickname: z.string().max(100), monster: monsterBody });
// "Taken" tells whether a name exists, so nobody may ask it for a whole list of names.
const perMinute = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

export function profileRoutes(app: FastifyInstance, services: WebServices): void {
  app.patch("/api/profile", perMinute, async (request, reply) => {
    const parsed = profileBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const outcome = await saveLearnerProfile(services.learnerProfileRepository, request.learner.id, {
      nickname: parsed.data.nickname,
      monster: parsed.data.monster as Monster,
    });
    if (outcome.status === "invalid_nickname") {
      return reply.status(400).send({ code: "invalid_nickname", reason: outcome.problem });
    }
    if (outcome.status === "nickname_taken") return reply.status(409).send({ code: "nickname_taken" });
    return outcome.profile;
  });
}
