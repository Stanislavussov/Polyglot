import { findWordOfDay, logEvent, saveWordOfDay, wordOfDay } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess, speak } from "./card-audio.js";

const paramsSchema = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const languageSchema = z.object({ language: z.string().min(2).max(8) });

/** The word above the translate box. Its text always comes from the table, so nobody speaks or saves free text here. */
export function wordOfDayRoutes(app: FastifyInstance, services: WebServices): void {
  async function named(userId: number, params: unknown, language: unknown) {
    const id = paramsSchema.safeParse(params);
    const lang = languageSchema.safeParse(language);
    return id.success && lang.success ? findWordOfDay(services, userId, id.data.id, lang.data.language) : null;
  }

  app.get("/api/word-of-day", async (request) => {
    const { learner } = request;
    const word = await wordOfDay(services, learner.id, new Date());
    if (!word) return { word: null };
    const source = services.languageCache.getLang(word.lang);
    const [entry, audio] = await Promise.all([
      source ? services.vocabularyRepository.findByOriginalAndSource(learner.id, word.text, source.id) : null,
      audioAccess(services, learner),
    ]);
    return { word: { ...word, entryId: entry?.id ?? null, audio } };
  });

  app.post("/api/word-of-day/:id/save", async (request, reply) => {
    const { learner } = request;
    const word = await named(learner.id, request.params, request.body);
    const entryId = word && (await saveWordOfDay(services, learner.id, word, learner.subscriptionPlan));
    if (!entryId) return reply.status(404).send({ code: "not_found" });
    logEvent("web.word_of_day_saved", { entryId, language: word.lang });
    return { entryId };
  });

  app.get("/api/word-of-day/:id/audio", async (request, reply) => {
    const word = await named(request.learner.id, request.params, request.query);
    if (!word) return reply.status(404).send({ code: "not_found" });
    return speak(services, request.learner, reply, word.lang, word.text);
  });
}
