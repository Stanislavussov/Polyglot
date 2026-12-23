import {
  AICircuitOpenError,
  AITimeoutError,
  errorFields,
  logEvent,
  MAX_QUICK_LOOKUP_LENGTH,
  runPhotoWords,
  runQuickLookup,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { saveWordAsCard } from "./save-word.js";

// The browser shrinks a photo to well under 1 MB first; the rest is headroom.
const MAX_JPEG_BYTES = 4 * 1024 * 1024;

const wordSchema = z.object({
  text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH),
  sourceLang: z.string().min(2).max(8),
});

const perMinute = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

function isJpeg(body: unknown): body is Buffer {
  return Buffer.isBuffer(body) && body.length > 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
}

/** Words from a photo: the photo is read by the model and dropped; nothing of it is stored or logged. */
export function photoRoutes(app: FastifyInstance, services: WebServices): void {
  app.addContentTypeParser("image/jpeg", { parseAs: "buffer", bodyLimit: MAX_JPEG_BYTES }, (_request, body, done) =>
    done(null, body),
  );

  app.post("/api/photo/words", { ...perMinute(10), bodyLimit: MAX_JPEG_BYTES }, async (request, reply) => {
    if (!isJpeg(request.body)) return reply.status(400).send({ code: "invalid_photo" });
    try {
      const outcome = await runPhotoWords(
        { user: request.learner, image: { bytes: request.body, mediaType: "image/jpeg" } },
        {
          settings: services.settings,
          translationRequests: services.translationRequestRepository,
          users: services.userRepository,
          ai: services.ai,
        },
      );
      if (outcome.status === "limit") {
        return reply.status(429).send({ code: "limit", reason: "photo_words", resetAt: outcome.resetAt.toISOString() });
      }
      if (outcome.status !== "done") return reply.status(422).send({ code: outcome.status });
      const { status: _status, ...body } = outcome;
      return body;
    } catch (err) {
      logEvent("photo_words.failed", { userId: request.learner.id, ...errorFields(err) }, "error");
      const busy = err instanceof AITimeoutError || err instanceof AICircuitOpenError;
      return reply.status(busy ? 504 : 502).send({ code: busy ? "timeout" : "photo_failed" });
    }
  });

  // Any other word on the photo, tapped by the learner: the extension's quick translation and its allowance.
  app.post("/api/photo/lookup", perMinute(60), async (request, reply) => {
    const parsed = wordSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    try {
      const outcome = await runQuickLookup(
        { user: request.learner, text: parsed.data.text, pageLang: parsed.data.sourceLang, channel: "web" },
        {
          settings: services.settings,
          translationRequests: services.translationRequestRepository,
          users: services.userRepository,
          vocabulary: services.vocabularyRepository,
          languageCache: services.languageCache,
          quickTranslations: services.quickTranslationRepository,
          ai: services.ai,
        },
      );
      if (outcome.status === "limit") {
        return reply
          .status(429)
          .send({ code: "limit", reason: "quick_lookup", resetAt: outcome.resetAt.toISOString() });
      }
      if (outcome.status !== "done") return reply.status(422).send({ code: outcome.status });
      return {
        text: outcome.text,
        sourceLang: outcome.sourceLang,
        translation: outcome.translations.map((entry) => entry.text).join(", "),
      };
    } catch (err) {
      if (err instanceof AITimeoutError || err instanceof AICircuitOpenError) {
        return reply.status(504).send({ code: "timeout" });
      }
      throw err;
    }
  });

  app.post("/api/photo/save", perMinute(60), async (request, reply) => {
    const parsed = wordSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    return saveWordAsCard(services, request.learner, reply, parsed.data, "web");
  });
}
