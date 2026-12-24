import { CUSTOMS_LEVELS, logEvent, saveCustomsWord, startWordCustoms } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess } from "./card-audio.js";

const words = z.array(z.string().min(1).max(60)).max(200).default([]);
const startSchema = z.object({ level: z.enum(CUSTOMS_LEVELS).optional(), seen: words, again: words });
const saveSchema = z.object({ id: z.string().min(1).max(60) });

/** "Word customs": the server deals ready-made passports, the browser checks them, a word met there can be saved. */
export function customsRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/customs", async (request, reply) => {
    const body = startSchema.safeParse(request.body ?? {});
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const game = await startWordCustoms(services, request.learner.id, new Date(), body.data);
    logEvent("web.customs_started", {
      words: game?.session.items.length ?? 0,
      language: game?.language ?? null,
      level: game?.level ?? null,
    });
    return { game, audio: await audioAccess(services, request.learner) };
  });

  app.post("/api/games/customs/words", async (request, reply) => {
    const body = saveSchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_word" });
    const entryId = await saveCustomsWord(services, {
      userId: request.learner.id,
      id: body.data.id,
      plan: request.learner.subscriptionPlan,
    });
    if (!entryId) return reply.status(404).send({ code: "not_found" });
    logEvent("web.customs_word_saved", { entryId });
    return { entryId };
  });
}
