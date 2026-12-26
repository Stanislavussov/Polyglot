import { findStarterWord, logEvent, type SrsRating } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { rateWord } from "./rate-word.js";
import { sentAt } from "./sent-at.js";

type Game = "snake" | "feed";

const MAX_MISSES = 100;
const MAX_GIVEN = 200;

// Everything but `result` is optional: a page opened before a release sends the result alone. Too much is cut, not
// refused: the browser drops an answer the server refuses.
const answerFields = {
  misses: z
    .number()
    .int()
    .min(0)
    .transform((count) => Math.min(count, MAX_MISSES))
    .optional(),
  given: z
    .string()
    .transform((text) => text.trim().slice(0, MAX_GIVEN) || undefined)
    .optional(),
  answerId: z.uuid().optional(),
  at: sentAt,
};
const paramsSchema = z.object({ entryId: z.coerce.number().int().positive().max(2_147_483_647) });
const starterFields = { id: z.string().min(1).max(60), language: z.string().min(2).max(8) };

const resultOf = (ratings: Readonly<Record<string, SrsRating>>) =>
  z.string().refine((result) => Object.hasOwn(ratings, result));

/** A dictionary word as it was played: a review, or only a record when it is too weak a sign to count as one (`practice`). */
export function playedWordRoute(
  app: FastifyInstance,
  services: WebServices,
  game: Game,
  ratings: Readonly<Record<string, SrsRating>>,
): void {
  const bodySchema = z.object({
    result: resultOf(ratings),
    practice: z.boolean().default(false),
    lang: z.string().min(2).max(8).optional(),
    ...answerFields,
  });

  app.post(`/api/games/${game}/words/:entryId`, async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const body = bodySchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "invalid_result" });
    const userId = request.learner.id;
    const { entryId } = params.data;
    const { result, practice, ...answer } = body.data;
    const rating = ratings[result] as SrsRating;
    const reviews = services.wordReviewRepository;
    if (answer.answerId && (await reviews.hasAnswer(userId, answer.answerId))) return reply.status(204).send();

    let scheduled = 0;
    if (practice) {
      const own = await services.vocabularyRepository.findEntrySrsRows(userId, entryId);
      if (own.length === 0) return reply.status(404).send({ code: "not_found" });
      await reviews.logPractice(userId, { entryId }, game, { ...answer, rating });
    } else {
      const written = await rateWord(services, userId, entryId, rating, game, answer);
      if (!written) return reply.status(404).send({ code: "not_found" });
      scheduled = written.size;
    }
    logEvent(`web.${game}_word_played`, { entryId, result, scheduled, misses: answer.misses });
    return reply.status(204).send();
  });
}

/** A ready-made word as it was played. It has no schedule, but a mistake in it is a mistake too. */
export function playedStarterRoute(
  app: FastifyInstance,
  services: WebServices,
  game: Game,
  ratings: Readonly<Record<string, SrsRating>>,
): void {
  const bodySchema = z.object({ result: resultOf(ratings), ...starterFields, ...answerFields });

  app.post(`/api/games/${game}/starters/played`, async (request, reply) => {
    const body = bodySchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_result" });
    const userId = request.learner.id;
    const { result, id: starterId, language: lang, ...answer } = body.data;
    const settings = await services.userRepository.getSettings(userId);
    if (!settings || !findStarterWord(starterId, lang, settings.nativeLang)) {
      return reply.status(404).send({ code: "not_found" });
    }
    const rating = ratings[result] as SrsRating;
    await services.wordReviewRepository.logPractice(userId, { starterId, lang }, game, { ...answer, rating });
    logEvent(`web.${game}_word_played`, { starterId, lang, result, misses: answer.misses });
    return reply.status(204).send();
  });
}
