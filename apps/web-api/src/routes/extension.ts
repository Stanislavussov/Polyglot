import {
  AICircuitOpenError,
  AITimeoutError,
  creditEffort,
  logEvent,
  MAX_QUICK_LOOKUP_LENGTH,
  type QuickLookupOutcome,
  resolvePronounceableText,
  runQuickLookup,
  runTranslation,
  saveTranslationToDictionary,
  selectPronounceableLangs,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { EXTENSION_TOKEN_PATH } from "../auth/extension-guard.js";
import {
  readSpeechToken,
  redeemConnectCode,
  signConnectCode,
  signExtensionToken,
  signSpeechToken,
} from "../auth/extension-token.js";
import type { WebServices } from "../services.js";
import { audioAccess, languageOrder, speak } from "./card-audio.js";

const base64url = z.string().regex(/^[\w-]{43}$/);
const codeSchema = z.object({ challenge: base64url });
const tokenSchema = z.object({
  code: z.string().min(1).max(400),
  verifier: base64url,
  browser: z.string().trim().min(1).max(40),
});
const lookupSchema = z.object({
  // Generous on purpose: the length rule (and its message) belongs to core.
  text: z.string().max(2_000),
  pageLang: z.string().max(35).optional(),
});
const saveSchema = z.object({
  text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH),
  sourceLang: z.string().min(2).max(8),
});
const speakSchema = z.object({ token: z.string().min(1).max(2_000) });
const idSchema = z.object({ id: z.coerce.number().int().positive() });

type ShownWord = Pick<Extract<QuickLookupOutcome, { status: "done" }>, "text" | "sourceLang" | "translations">;

const perMinute = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

export function extensionRoutes(app: FastifyInstance, services: WebServices, secret: string): void {
  const connections = services.extensionConnectionRepository;

  /** A token per word that can be heard: like the card's speaker buttons, every language but the learner's own. */
  async function wordAudio(user: User, { text, sourceLang, translations }: ShownWord) {
    const order = await languageOrder(services, user.id);
    const card = {
      sourceLang,
      original: text,
      translations: Object.fromEntries(translations.map((entry) => [entry.lang, entry])),
    };
    const tokens = selectPronounceableLangs(card, order).map((lang) => [
      lang,
      signSpeechToken(secret, user.id, { lang, text: resolvePronounceableText(card, lang, order) }),
    ]);
    return { access: await audioAccess(services, user), tokens: Object.fromEntries(tokens) as Record<string, string> };
  }

  // ── The website's side: a signed-in learner connects a browser and can cut it off ──

  app.get("/api/extensions", async (request) => ({
    items: (await connections.listForUser(request.learner.id)).map(({ id, browser, createdAt, lastUsedAt }) => ({
      id,
      browser,
      createdAt: createdAt.toISOString(),
      lastUsedAt: lastUsedAt.toISOString(),
    })),
  }));

  app.post("/api/extensions/code", perMinute(20), async (request, reply) => {
    const parsed = codeSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_challenge" });
    return { code: signConnectCode(secret, request.learner.id, parsed.data.challenge) };
  });

  app.delete("/api/extensions/:id", async (request, reply) => {
    const parsed = idSchema.safeParse(request.params);
    if (!parsed.success || !(await connections.remove(parsed.data.id, request.learner.id))) {
      return reply.status(404).send({ code: "not_found" });
    }
    logEvent("extension.disconnected", { userId: request.learner.id, by: "website" });
    return reply.status(204).send();
  });

  // ── The extension's side ──

  app.post(EXTENSION_TOKEN_PATH, perMinute(20), async (request, reply) => {
    const parsed = tokenSchema.safeParse(request.body);
    const userId = parsed.success ? redeemConnectCode(secret, parsed.data.code, parsed.data.verifier) : null;
    if (!parsed.success || userId === null) return reply.status(400).send({ code: "invalid_code" });
    const connection = await connections.create(userId, parsed.data.browser);
    logEvent("extension.connected", { userId, browser: connection.browser });
    return { token: signExtensionToken(secret, { connectionId: connection.id, userId }) };
  });

  app.post("/api/ext/disconnect", async (request, reply) => {
    await connections.remove(request.extensionConnectionId, request.learner.id);
    logEvent("extension.disconnected", { userId: request.learner.id, by: "extension" });
    return reply.status(204).send();
  });

  app.post("/api/ext/lookup", perMinute(60), async (request, reply) => {
    const parsed = lookupSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, pageLang } = parsed.data;
    try {
      const outcome = await runQuickLookup(
        { user: request.learner, text, ...(pageLang ? { pageLang } : {}) },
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
      switch (outcome.status) {
        case "done": {
          const { status: _status, ...body } = outcome;
          return { ...body, audio: await wordAudio(request.learner, outcome) };
        }
        case "limit":
          return reply
            .status(429)
            .send({ code: "limit", limit: outcome.limit, resetAt: outcome.resetAt.toISOString() });
        case "rejected":
          return reply.status(422).send({ code: "rejected", reason: outcome.reason });
        default:
          return reply.status(422).send({ code: outcome.status });
      }
    } catch (err) {
      if (err instanceof AITimeoutError || err instanceof AICircuitOpenError) {
        return reply.status(504).send({ code: "timeout" });
      }
      throw err;
    }
  });

  app.post("/api/ext/speak", perMinute(30), async (request, reply) => {
    const parsed = speakSchema.safeParse(request.body);
    const word = parsed.success ? readSpeechToken(secret, request.learner.id, parsed.data.token) : null;
    if (!word) return reply.status(400).send({ code: "invalid_token" });
    return speak(services, request.learner, reply, word.lang, word.text, "extension");
  });

  // Save makes the full card the website would, once: far fewer words are saved than looked up.
  // It is a normal translation, so it counts as one.
  app.post("/api/ext/save", perMinute(20), async (request, reply) => {
    const parsed = saveSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_text" });
    const { text, sourceLang } = parsed.data;
    const user = request.learner;

    // A repeated tap, or a retry after the browser gave up waiting, must not pay for a second card.
    const language = services.languageCache.getLang(sourceLang);
    const kept = language && (await services.vocabularyRepository.findByOriginalAndSource(user.id, text, language.id));
    if (kept) return { entryId: kept.id };

    const outcome = await runTranslation(
      {
        user,
        text,
        channel: "extension",
        // `once`: the word may be in a language the learner does not study, and stays out of their settings.
        answer: { sourceLang, once: true, asWritten: true },
      },
      {
        settings: services.settings,
        users: services.userRepository,
        translationRequests: services.translationRequestRepository,
        ...(services.subscriptionRepository ? { subscriptions: services.subscriptionRepository } : {}),
        templates: services.translationTemplateRepository,
        ai: services.ai,
        contextLookup: services.contextLookup,
        wordLanguageSweep: services.wordLanguageSweep,
        languageDetections: services.languageDetectionRepository,
      },
    );
    if (outcome.status === "limit") {
      return reply.status(429).send({ code: "limit", reason: outcome.reason, resetAt: outcome.resetAt.toISOString() });
    }
    if (outcome.status === "timeout") return reply.status(504).send({ code: "timeout" });
    if (outcome.status !== "done" || outcome.inputType === "sentence") {
      return reply.status(422).send({ code: "cannot_save" });
    }
    await creditEffort(services.momentumService, {
      userId: user.id,
      kind: "translate",
      dedupeKey: `translate:${outcome.translationRequestId}`,
    });
    const entryId = await saveTranslationToDictionary(
      {
        languageCache: services.languageCache,
        vocabulary: services.vocabularyRepository,
        dictionaries: services.vocabularyDictionaryRepository,
      },
      user.id,
      outcome.output,
      outcome.inputType,
      "extension",
    );
    if (entryId === null) return reply.status(422).send({ code: "cannot_save" });
    await creditEffort(services.momentumService, { userId: user.id, kind: "save", dedupeKey: `save:${entryId}` });
    return { entryId };
  });
}
