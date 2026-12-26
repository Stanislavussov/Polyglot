import { lockSpeech, logEvent, type PhraseGame, phraseAround, savedGamePhrases, saveGamePhrase } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { speak } from "./card-audio.js";
import { saveWordAsCard } from "./save-word.js";

const GAMES: readonly PhraseGame[] = ["run", "slope", "lock", "radio"];
const idSchema = z.string().min(1).max(60);
const namedSchema = z.object({ id: idSchema });
const wordSchema = z.object({ id: idSchema, word: z.string().min(1).max(60) });
const lookupSchema = z.object({ ids: z.array(idSchema).max(200) });

/** Phrases of the games that ship their own. The client names one by id, so nobody saves or speaks free text through a game. */
export function gamePhraseRoutes(app: FastifyInstance, services: WebServices): void {
  for (const game of GAMES) {
    app.post(`/api/games/${game}/phrases/saved`, async (request, reply) => {
      const body = lookupSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_ids" });
      return { ids: await savedGamePhrases(services, { userId: request.learner.id, game, ids: body.data.ids }) };
    });

    app.post(`/api/games/${game}/phrases`, async (request, reply) => {
      const body = namedSchema.safeParse(request.body);
      const { id: userId, subscriptionPlan: plan } = request.learner;
      const entryId = body.success ? await saveGamePhrase(services, { userId, game, id: body.data.id, plan }) : null;
      if (!entryId) return reply.status(404).send({ code: "not_found" });
      logEvent("web.game_phrase_saved", { entryId, game });
      return { entryId };
    });
  }

  app.get("/api/games/lock/audio", async (request, reply) => {
    const query = namedSchema.safeParse(request.query);
    const spoken = query.success ? await lockSpeech(services, request.learner.id, query.data.id) : null;
    if (!spoken) return reply.status(404).send({ code: "not_found" });
    return speak(services, request.learner, reply, spoken.lang, spoken.text);
  });

  // A single word heard on the radio becomes a full card, made as any translation is.
  app.post(
    "/api/games/radio/words",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = wordSchema.safeParse(request.body);
      const context = body.success ? phraseAround("radio", body.data.id, body.data.word) : null;
      if (!body.success || !context) return reply.status(404).send({ code: "not_found" });
      return saveWordAsCard(
        services,
        request.learner,
        reply,
        { text: body.data.word, sourceLang: "en", context },
        "web",
      );
    },
  );
}
