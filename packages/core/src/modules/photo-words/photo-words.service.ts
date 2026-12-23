import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { AIImage, AIPort } from "../../ports/ai.port.js";
import type { PhotoWordsConfig } from "../../ports/settings.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { isSupportedLanguage } from "../i18n/language-registry.js";
import { getDailyWindowReset, getDailyWindowStart } from "../rate-limit/rate-limit.service.js";
import { askPhotoWords, type PhotoWord } from "./photo-words.prompt.js";
import { PHOTO_WORDS_DAILY_CEILING } from "./photo-words-config.js";

export interface PhotoWordsDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings">;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export type PhotoWordsOutcome =
  | {
      status: "done";
      sourceLang: string;
      words: PhotoWord[];
      /** False for a language the dictionary cannot hold. */
      canSave: boolean;
    }
  | { status: "no_languages" }
  | { status: "no_text" }
  | { status: "limit"; resetAt: Date };

/** How many photos this learner may read per day. A plan missing from the table gets 0. */
export function photoWordsLimit(user: QuotaSubject, config: Pick<PhotoWordsConfig, "dailyByPlan">): number {
  if (isUnlimitedRole(user.audienceGroup)) return PHOTO_WORDS_DAILY_CEILING;
  const limit = config.dailyByPlan[user.subscriptionPlan];
  if (limit === null) return PHOTO_WORDS_DAILY_CEILING;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, PHOTO_WORDS_DAILY_CEILING) : 0;
}

/** A photo of a text into the words worth learning. The photo is read once and kept nowhere. */
export async function runPhotoWords(
  request: { user: QuotaSubject; image: AIImage },
  deps: PhotoWordsDeps,
): Promise<PhotoWordsOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user, image } = request;

  const settings = await deps.users.getSettings(user.id);
  const nativeLang = settings?.nativeLang ?? "en";
  const learningLangs = (settings?.learningLangs ?? []).filter((code) => code !== nativeLang);
  if (learningLangs.length === 0) return { status: "no_languages" };

  const config = await deps.settings.getPhotoWordsConfig();
  const used = await deps.translationRequests.countRequestsInWindow(user.id, "[photoWords]", getDailyWindowStart());
  if (used >= photoWordsLimit(user, config)) {
    log("limit.reached", { userId: user.id, reason: "photo_words", channel: "web" });
    return { status: "limit", resetAt: getDailyWindowReset() };
  }

  const model = config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan));
  const reply = await askPhotoWords(deps.ai, { image, nativeLang, learningLangs, model, userId: user.id });
  await recordAiUsage(deps, user.id, "photoWords", 0, reply?.sourceLang ?? null, [nativeLang]);
  log("photo_words.completed", {
    sourceLang: reply?.sourceLang ?? null,
    words: reply?.words.length ?? 0,
    bytes: image.bytes.byteLength,
    ms: Date.now() - startedAt,
  });
  // A page in the learner's own language has nothing to learn from.
  if (!reply || reply.sourceLang === nativeLang) return { status: "no_text" };
  return { status: "done", ...reply, canSave: isSupportedLanguage(reply.sourceLang) };
}
