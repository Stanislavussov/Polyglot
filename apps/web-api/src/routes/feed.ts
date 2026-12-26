import { FEED_REVIEW_RATING, logEvent, startWordFeed } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess } from "./card-audio.js";
import { playedStarterRoute, playedWordRoute } from "./played-word.js";

const entries = z.array(z.number().int().positive()).max(200).default([]);
const starters = z.array(z.string().max(60)).max(200).default([]);
const startSchema = z.object({
  seen: entries,
  seenStarters: starters,
  again: entries,
  againStarters: starters,
  unlearnt: z.boolean().optional(),
  learnt: z.boolean().optional(),
  language: z.string().min(2).max(8).optional(),
  byEar: z.boolean().default(false),
});

/** "Feed the monster". Ready-made words are saved and spoken through the snake's starter routes: the set is one. */
export function feedRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/feed", async (request, reply) => {
    const body = startSchema.safeParse(request.body ?? {});
    if (!body.success) return reply.status(400).send({ code: "invalid_seen" });
    const audio = await audioAccess(services, request.learner);
    // A plan can end after the choice was made: words nobody can hear are dealt to be read.
    const byEar = body.data.byEar && audio === "ok";
    const game = await startWordFeed(services, request.learner.id, new Date(), { ...body.data, byEar });
    logEvent("web.feed_started", {
      words: game?.items.length ?? 0,
      readyMade: game?.items.filter((item) => item.starterId).length ?? 0,
      languages: [...new Set(game?.items.map((item) => item.lang))],
      byEar,
    });
    return { game, audio };
  });

  playedWordRoute(app, services, "feed", FEED_REVIEW_RATING);
  playedStarterRoute(app, services, "feed", FEED_REVIEW_RATING);
}
