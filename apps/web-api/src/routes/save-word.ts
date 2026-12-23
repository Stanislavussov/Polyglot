import {
  creditEffort,
  MAX_CONTEXT_LENGTH,
  runTranslation,
  saveTranslationToDictionary,
  type User,
} from "@polyglot/core";
import type { FastifyReply } from "fastify";
import type { WebServices } from "../services.js";

/**
 * A word that was only looked up becomes the full card the website would make, once: far fewer words
 * are saved than looked up. It is a normal translation, so it counts as one. Shared by the browser
 * extension and the words picked on a photo.
 */
export async function saveWordAsCard(
  services: WebServices,
  user: User,
  reply: FastifyReply,
  word: { text: string; sourceLang: string; context?: string },
  channel: "extension" | "web",
) {
  const { text, sourceLang, context } = word;
  // A repeated tap, or a retry after the browser gave up waiting, must not pay for a second card.
  const language = services.languageCache.getLang(sourceLang);
  const kept = language && (await services.vocabularyRepository.findByOriginalAndSource(user.id, text, language.id));
  if (kept) return { entryId: kept.id };

  const outcome = await runTranslation(
    {
      user,
      text,
      channel,
      // `once`: the word may be in a language the learner does not study, and stays out of their settings.
      // The sentence keeps the saved card on the meaning the learner has just been shown.
      answer: {
        sourceLang,
        once: true,
        asWritten: true,
        ...(context ? { context: context.slice(0, MAX_CONTEXT_LENGTH) } : {}),
      },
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
    channel,
  );
  if (entryId === null) return reply.status(422).send({ code: "cannot_save" });
  await creditEffort(services.momentumService, { userId: user.id, kind: "save", dedupeKey: `save:${entryId}` });
  return { entryId };
}
