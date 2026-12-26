import {
  AICircuitOpenError,
  AITimeoutError,
  errorFields,
  FEATURE_KEYS,
  logEvent,
  MAX_CONTEXT_LENGTH,
  MAX_QUICK_LOOKUP_LENGTH,
  runPhotoTranslate,
  runPhotoWords,
  runQuickLookup,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { featureLocked, hasFeature } from "./learn-shared.js";
import { saveWordAsCard } from "./save-word.js";

// The browser shrinks a photo to well under 1 MB first; the rest is headroom.
const MAX_JPEG_BYTES = 4 * 1024 * 1024;

const wordSchema = z.object({
  text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH),
  sourceLang: z.string().min(2).max(8),
  /** The sentence around it. Generous on purpose: core cuts a longer one. */
  context: z
    .string()
    .max(MAX_CONTEXT_LENGTH * 10)
    .optional(),
});

/** The language the learner named, when the detected one was wrong; any language, not only those we teach. */
const translateQuerySchema = z.object({
  from: z
    .string()
    .regex(/^[a-z]{2,3}$/)
    .optional(),
});

const perMinute = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

function sendPhotoFailure(
  reply: FastifyReply,
  event: "photo_words.failed" | "photo_translate.failed",
  userId: number,
  err: unknown,
) {
  logEvent(event, { userId, ...errorFields(err) }, "error");
  const busy = err instanceof AITimeoutError || err instanceof AICircuitOpenError;
  return reply.status(busy ? 504 : 502).send({ code: busy ? "timeout" : "photo_failed" });
}

function isJpeg(body: unknown): body is Buffer {
  return Buffer.isBuffer(body) && body.length > 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
}

/** A photo is read by the model and dropped; nothing of it is stored or logged. */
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
      return sendPhotoFailure(reply, "photo_words.failed", request.learner.id, err);
    }
  });

  app.post("/api/photo/translate", { ...perMinute(10), bodyLimit: MAX_JPEG_BYTES }, async (request, reply) => {
    const user = request.learner;
    if (!(await hasFeature(services, user, FEATURE_KEYS.photoTranslate))) {
      return featureLocked(reply, FEATURE_KEYS.photoTranslate);
    }
    if (!isJpeg(request.body)) return reply.status(400).send({ code: "invalid_photo" });
    const query = translateQuerySchema.safeParse(request.query);
    if (!query.success) return reply.status(400).send({ code: "invalid_language" });
    try {
      const outcome = await runPhotoTranslate(
        { user, image: { bytes: request.body, mediaType: "image/jpeg" }, fromLang: query.data.from ?? null },
        {
          settings: services.settings,
          translationRequests: services.translationRequestRepository,
          users: services.userRepository,
          ai: services.ai,
        },
      );
      if (outcome.status === "limit") {
        return reply
          .status(429)
          .send({ code: "limit", reason: "photo_translate", resetAt: outcome.resetAt.toISOString() });
      }
      if (outcome.status !== "done") return reply.status(422).send({ code: outcome.status });
      const { status: _status, ...body } = outcome;
      return body;
    } catch (err) {
      return sendPhotoFailure(reply, "photo_translate.failed", user.id, err);
    }
  });

  // A word on the photo or anywhere on the site, picked by the learner: the extension's quick translation and its allowance.
  app.post("/api/photo/lookup", perMinute(60), async (request, reply) => {
    const parsed = wordSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, sourceLang: pageLang, context } = parsed.data;
    try {
      const outcome = await runQuickLookup(
        { user: request.learner, text, pageLang, channel: "web", ...(context ? { context } : {}) },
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
        saved: outcome.savedEntryId !== null,
        canSave: outcome.canSave,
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
    const { context, ...word } = parsed.data;
    return saveWordAsCard(services, request.learner, reply, { ...word, ...(context ? { context } : {}) }, "web");
  });
}
