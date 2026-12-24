import { learnerStreak, MONSTER_PART_NAMES, MONSTER_PARTS, type Monster, saveLearnerProfile } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

// Not strict: a tab opened before a part was dropped still sends it, and its Save must work; core ignores the extra.
const monsterBody = z.object(Object.fromEntries(MONSTER_PART_NAMES.map((part) => [part, z.enum(MONSTER_PARTS[part])])));
const profileBody = z.object({ nickname: z.string().max(100), monster: monsterBody });
const progressBody = z.object({ shown: z.boolean() });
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

  /** What the learner has earned for adding words to shared dictionaries, and how the days are going. */
  app.get("/api/rewards", async (request) => {
    const userId = request.learner.id;
    const [streak, earned] = await Promise.all([
      learnerStreak(services, userId),
      services.rewardRepository.earned(userId),
    ]);
    return { ...streak, earned: earned.map(({ reward }) => reward) };
  });

  app.post("/api/rewards/seen", async (request, reply) => {
    await services.rewardRepository.markSeen(request.learner.id);
    return reply.status(204).send();
  });

  app.put("/api/profile/shows-progress", async (request, reply) => {
    const parsed = progressBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    await services.learnerProfileRepository.setShowsProgress(request.learner.id, parsed.data.shown);
    return parsed.data;
  });
}
