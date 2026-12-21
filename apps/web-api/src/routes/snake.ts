import { logEvent, SNAKE_REVIEW_RATING, startWordSnake } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { rateWord } from "./rate-word.js";

const startSchema = z.object({
  // Words this visit already played: the next game brings others first.
  seen: z.array(z.number().int().positive()).max(200).default([]),
});
const paramsSchema = z.object({ entryId: z.coerce.number().int().positive() });
const resultSchema = z.object({ result: z.enum(["solved", "helped", "skipped"]) });

/** The word game: the server deals it from the dictionary, the browser plays it, each word played comes back as a review. */
export function snakeRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/snake", async (request, reply) => {
    const body = startSchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_seen" });
    const game = await startWordSnake(services, request.learner.id, new Date(), body.data.seen);
    logEvent("web.snake_started", { words: game?.items.length ?? 0, language: game?.languageCode ?? null });
    return { game };
  });

  app.post("/api/games/snake/words/:entryId", async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const body = resultSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "invalid_result" });
    const { entryId } = params.data;
    const { result } = body.data;
    const written = await rateWord(services, request.learner.id, entryId, SNAKE_REVIEW_RATING[result], "snake");
    if (!written) return reply.status(404).send({ code: "not_found" });
    logEvent("web.snake_word_played", { entryId, result, scheduled: written.size });
    return reply.status(204).send();
  });
}
