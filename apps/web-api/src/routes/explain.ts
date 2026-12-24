import {
  AICircuitOpenError,
  AITimeoutError,
  errorFields,
  explainWord,
  logEvent,
  MAX_EXPLANATION_LENGTH,
  startWordExplain,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { audioAccess } from "./card-audio.js";
import { rateWord } from "./rate-word.js";

const languageCode = z.string().min(2).max(8);
const startSchema = z.object({
  seen: z.array(z.number().int().positive()).max(200).default([]),
  seenStarters: z.array(z.string().max(60)).max(200).default([]),
  language: languageCode.optional(),
});
const describeSchema = z.object({
  word: z.union([
    z.object({ entryId: z.number().int().positive() }),
    z.object({ starterId: z.string().min(1).max(60) }),
  ]),
  language: languageCode,
  description: z.string().trim().min(1).max(MAX_EXPLANATION_LENGTH),
  /** The translation was looked at first: recalled, but with effort. */
  helped: z.boolean().default(false),
});

/** A guess already paid for must reach the learner even when its grade is not stored. */
async function grade(services: WebServices, userId: number, entryId: number, helped: boolean): Promise<void> {
  try {
    await rateWord(services, userId, entryId, helped ? "hard" : "good", "explain");
  } catch (err) {
    logEvent("word_explain.grade_failed", { userId, entryId, ...errorFields(err) }, "error");
  }
}

/** "Explain it to the monster". Ready-made words are saved and spoken through the snake's starter routes: the set is one. */
export function explainRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/games/explain", async (request, reply) => {
    const body = startSchema.safeParse(request.body ?? {});
    if (!body.success) return reply.status(400).send({ code: "invalid_seen" });
    const game = await startWordExplain(services, request.learner.id, new Date(), body.data);
    logEvent("web.explain_started", {
      words: game?.items.length ?? 0,
      readyMade: game?.items.filter((item) => item.starterId).length ?? 0,
      language: game?.languageCode ?? null,
    });
    return { game, audio: await audioAccess(services, request.learner) };
  });

  app.post(
    "/api/games/explain/descriptions",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = describeSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_text" });
      const { helped, ...description } = body.data;
      const user = request.learner;
      try {
        const outcome = await explainWord(
          { user, ...description },
          {
            settings: services.settings,
            translationRequests: services.translationRequestRepository,
            users: services.userRepository,
            vocabulary: services.vocabularyRepository,
            languageCache: services.languageCache,
            ai: services.ai,
          },
        );
        if (outcome.status === "not_found") return reply.status(404).send({ code: "not_found" });
        if (outcome.status === "limit") {
          return reply
            .status(429)
            .send({ code: "limit", reason: "word_explain", resetAt: outcome.resetAt.toISOString() });
        }
        // Graded here, not by the browser: the server is the one that knows the word was understood. A miss is no grade,
        // since a word can be known well and still be hard to describe.
        if (outcome.status === "guessed" && "entryId" in description.word) {
          await grade(services, user.id, description.word.entryId, helped);
        }
        return outcome;
      } catch (err) {
        logEvent("word_explain.failed", { userId: user.id, ...errorFields(err) }, "error");
        const busy = err instanceof AITimeoutError || err instanceof AICircuitOpenError;
        return reply.status(busy ? 504 : 502).send({ code: busy ? "timeout" : "explain_failed" });
      }
    },
  );
}
