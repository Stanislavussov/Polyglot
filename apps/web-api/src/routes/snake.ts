import {
  findStarterWord,
  logEvent,
  SNAKE_REVIEW_RATING,
  type StarterWord,
  saveStarterWord,
  startWordSnake,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess, speak } from "./card-audio.js";
import { planWords } from "./plan-words.js";
import { playedStarterRoute, playedWordRoute } from "./played-word.js";

const startSchema = z.object({
  // Words this visit already played: the next game brings others first.
  seen: z.array(z.number().int().positive()).max(200).default([]),
  seenStarters: z.array(z.string().max(60)).max(200).default([]),
  language: z.string().min(2).max(8).optional(),
  learn: z.boolean().default(false),
});
const starterSchema = z.object({ id: z.string().min(1).max(60), language: z.string().min(2).max(8) });

/** The word game: the server deals it from the dictionary, the browser plays it, each word played comes back as a review. */
export function snakeRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/snake", async (request, reply) => {
    const body = startSchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_seen" });
    const { learn, ...asked } = body.data;
    const fresh = learn ? await planWords(services, request, asked.language) : [];
    const game = await startWordSnake(services, request.learner.id, new Date(), { ...asked, again: fresh });
    logEvent("web.snake_started", {
      words: game?.items.length ?? 0,
      readyMade: game?.items.filter((item) => item.starterId).length ?? 0,
      language: game?.languageCode ?? null,
    });
    return { game, audio: await audioAccess(services, request.learner) };
  });

  /** The client names a ready-made word; its text always comes from the set, so nobody speaks or saves free text here. */
  async function namedStarter(
    userId: number,
    query: unknown,
  ): Promise<{ word: StarterWord; learningLang: string; nativeLang: string } | null> {
    const parsed = starterSchema.safeParse(query);
    const settings = parsed.success ? await services.userRepository.getSettings(userId) : null;
    if (!parsed.success || !settings?.learningLangs.includes(parsed.data.language)) return null;
    const { language: learningLang, id } = parsed.data;
    const word = findStarterWord(id, learningLang, settings.nativeLang);
    return word && { word, learningLang, nativeLang: settings.nativeLang };
  }

  app.post("/api/games/snake/starters", async (request, reply) => {
    const named = await namedStarter(request.learner.id, request.body);
    const entryId =
      named &&
      (await saveStarterWord(services, {
        ...named,
        userId: request.learner.id,
        plan: request.learner.subscriptionPlan,
      }));
    if (!entryId) return reply.status(404).send({ code: "not_found" });
    logEvent("web.snake_word_saved", { entryId, language: named?.learningLang });
    return { entryId };
  });

  app.get("/api/games/snake/starters/audio", async (request, reply) => {
    const named = await namedStarter(request.learner.id, request.query);
    if (!named) return reply.status(404).send({ code: "not_found" });
    return speak(services, request.learner, reply, named.learningLang, named.word.text);
  });

  playedWordRoute(app, services, "snake", SNAKE_REVIEW_RATING);
  playedStarterRoute(app, services, "snake", SNAKE_REVIEW_RATING);
}
