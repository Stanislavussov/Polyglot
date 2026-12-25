import { gamePhraseText, logEvent, type PhraseGame, savedGamePhrases, saveGamePhrase } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { speak } from "./card-audio.js";

const GAMES: readonly PhraseGame[] = ["run", "slope", "memes"];
const idSchema = z.string().min(1).max(60);
const saveSchema = z.object({ id: idSchema });
const lookupSchema = z.object({ ids: z.array(idSchema).max(200) });

/** Phrases of the games that ship their own. The client names one by id, so nobody saves free text through a game. */
export function gamePhraseRoutes(app: FastifyInstance, services: WebServices): void {
  for (const game of GAMES) {
    app.post(`/api/games/${game}/phrases/saved`, async (request, reply) => {
      const body = lookupSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_ids" });
      return { ids: await savedGamePhrases(services, { userId: request.learner.id, game, ids: body.data.ids }) };
    });

    app.post(`/api/games/${game}/phrases`, async (request, reply) => {
      const body = saveSchema.safeParse(request.body);
      const { id: userId, subscriptionPlan: plan } = request.learner;
      const entryId = body.success ? await saveGamePhrase(services, { userId, game, id: body.data.id, plan }) : null;
      if (!entryId) return reply.status(404).send({ code: "not_found" });
      logEvent("web.game_phrase_saved", { entryId, game });
      return { entryId };
    });
  }

  // The games play recordings that ship with the site; a meme's phrase is spoken like any other word.
  app.get("/api/games/memes/audio", async (request, reply) => {
    const query = saveSchema.safeParse(request.query);
    const text = query.success ? gamePhraseText("memes", query.data.id) : null;
    if (!text) return reply.status(404).send({ code: "not_found" });
    return speak(services, request.learner, reply, "en", text);
  });
}
