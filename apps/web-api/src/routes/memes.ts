import {
  AICircuitOpenError,
  AITimeoutError,
  describeMeme,
  errorFields,
  logEvent,
  MAX_MEME_DESCRIPTION_LENGTH,
  MAX_QUICK_LOOKUP_LENGTH,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { saveWordAsCard } from "./save-word.js";

const describeSchema = z.object({
  id: z.string().min(1).max(60),
  description: z.string().trim().min(1).max(MAX_MEME_DESCRIPTION_LENGTH),
});
const wordSchema = z.object({ text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH) });

/** "English in memes". The pictures ship with the site; the server hears what the learner says about one. */
export function memeRoutes(app: FastifyInstance, services: WebServices): void {
  app.post(
    "/api/games/memes/descriptions",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = describeSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_text" });
      const user = request.learner;
      try {
        const outcome = await describeMeme(
          { user, ...body.data },
          {
            settings: services.settings,
            translationRequests: services.translationRequestRepository,
            users: services.userRepository,
            ai: services.ai,
          },
        );
        if (outcome.status === "not_found") return reply.status(404).send({ code: "not_found" });
        if (outcome.status === "limit") {
          return reply.status(429).send({ code: "limit", reason: "meme_talk", resetAt: outcome.resetAt.toISOString() });
        }
        return outcome;
      } catch (err) {
        logEvent("meme_talk.failed", { userId: user.id, meme: body.data.id, ...errorFields(err) }, "error");
        const busy = err instanceof AITimeoutError || err instanceof AICircuitOpenError;
        return reply.status(busy ? 504 : 502).send({ code: busy ? "timeout" : "meme_failed" });
      }
    },
  );

  // A suggested word is only text: it becomes a card the way a word from a photo does, as one translation.
  app.post(
    "/api/games/memes/words",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = wordSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_text" });
      return saveWordAsCard(services, request.learner, reply, { text: body.data.text, sourceLang: "en" }, "web");
    },
  );
}
