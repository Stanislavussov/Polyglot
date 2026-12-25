import { wordStageCounts } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";

const ACTIVE_DAYS_WINDOW = 28;

/** Three figures of what was done; what to do next is on the Path (owner, 2026-12-25: the old screen was too heavy). */
export function progressRoutes(app: FastifyInstance, services: WebServices): void {
  app.get("/api/progress", async (request) => {
    const config = await services.settings.getMotivationConfig();
    if (!config.enabled) return { enabled: false };
    const userId = request.learner.id;
    const now = new Date();
    const [levels, activeDays] = await Promise.all([
      services.vocabularyRepository.countEntriesBySrsLevel(userId),
      services.momentumService.countActiveDays(userId, ACTIVE_DAYS_WINDOW, now),
    ]);
    await services.momentumService.touchSeen(userId, now);
    const { known, mature, learning } = wordStageCounts(levels);
    return { enabled: true, known: known + mature, learning, activeDays };
  });
}
