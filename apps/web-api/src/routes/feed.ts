import { FEED_REVIEW_RATING, logEvent, startWordFeed } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess } from "./card-audio.js";
import { rateWord } from "./rate-word.js";

const entries = z.array(z.number().int().positive()).max(200).default([]);
const starters = z.array(z.string().max(60)).max(200).default([]);
const startSchema = z.object({
  seen: entries,
  seenStarters: starters,
  again: entries,
  againStarters: starters,
  language: z.string().min(2).max(8).optional(),
});
const paramsSchema = z.object({ entryId: z.coerce.number().int().positive() });
const resultSchema = z.object({ result: z.enum(["fed", "missed"]) });

/** "Feed the monster". Ready-made words are saved and spoken through the snake's starter routes: the set is one. */
export function feedRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/feed", async (request, reply) => {
    const body = startSchema.safeParse(request.body ?? {});
    if (!body.success) return reply.status(400).send({ code: "invalid_seen" });
    const game = await startWordFeed(services, request.learner.id, new Date(), body.data);
    logEvent("web.feed_started", {
      words: game?.items.length ?? 0,
      readyMade: game?.items.filter((item) => item.starterId).length ?? 0,
      languages: [...new Set(game?.items.map((item) => item.lang))],
    });
    return { game, audio: await audioAccess(services, request.learner) };
  });

  app.post("/api/games/feed/words/:entryId", async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const body = resultSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "invalid_result" });
    const { entryId } = params.data;
    const { result } = body.data;
    const written = await rateWord(services, request.learner.id, entryId, FEED_REVIEW_RATING[result], "feed");
    if (!written) return reply.status(404).send({ code: "not_found" });
    logEvent("web.feed_word_played", { entryId, result, scheduled: written.size });
    return reply.status(204).send();
  });
}
