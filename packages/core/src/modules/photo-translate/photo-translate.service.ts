import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { AIImage, AIPort } from "../../ports/ai.port.js";
import type { PhotoTranslateConfig } from "../../ports/settings.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { learnerDay } from "../entitlements/learner-day.js";
import { dailyAllowance, type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { askPhotoTranslation, type PhotoBlock } from "./photo-translate.prompt.js";
import { PHOTO_TRANSLATE_DAILY_CEILING } from "./photo-translate-config.js";

export interface PhotoTranslateDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings">;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export type PhotoTranslateOutcome =
  | { status: "done"; sourceLang: string; otherLangs: string[]; blocks: PhotoBlock[] }
  | { status: "no_text" }
  /** Everything on the photo is already in the learner's native language. */
  | { status: "own_language" }
  | { status: "limit"; resetAt: Date };

/** How many photos this learner may have translated per day. A plan missing from the table gets 0. */
export function photoTranslateLimit(user: QuotaSubject, config: Pick<PhotoTranslateConfig, "dailyByPlan">): number {
  return dailyAllowance(user, config.dailyByPlan, PHOTO_TRANSLATE_DAILY_CEILING);
}

/**
 * A photo of any text into the learner's native language, each piece with its place on the photo. The language on
 * the photo may be any at all, not only those we teach: this is for reading a menu abroad, not for learning.
 * Whether the learner may use it (`photoTranslate`) is the caller's check. The photo is kept nowhere.
 */
export async function runPhotoTranslate(
  request: { user: QuotaSubject; image: AIImage; fromLang: string | null },
  deps: PhotoTranslateDeps,
): Promise<PhotoTranslateOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user, image, fromLang } = request;

  const settings = await deps.users.getSettings(user.id);
  const config = await deps.settings.getPhotoTranslateConfig();
  const day = learnerDay(settings);
  const used = await deps.translationRequests.countRequestsInWindow(user.id, "[photoTranslate]", day.start);
  if (used >= photoTranslateLimit(user, config)) {
    log("limit.reached", { userId: user.id, reason: "photo_translate", channel: "web" });
    return { status: "limit", resetAt: day.end };
  }

  const nativeLang = settings?.nativeLang ?? "en";
  const model = config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan));
  const reply = await askPhotoTranslation(deps.ai, { image, nativeLang, fromLang, model, userId: user.id });
  await recordAiUsage(deps, user.id, "photoTranslate", 0, reply.sourceLang, [nativeLang]);
  log("photo_translate.completed", {
    sourceLang: reply.sourceLang,
    corrected: fromLang !== null,
    blocks: reply.blocks.length,
    placed: reply.blocks.filter((block) => block.box).length,
    bytes: image.bytes.byteLength,
    ms: Date.now() - startedAt,
  });

  const { sourceLang, otherLangs, blocks } = reply;
  if (!sourceLang) return { status: "no_text" };
  if (blocks.length === 0) return { status: sourceLang === nativeLang ? "own_language" : "no_text" };
  return { status: "done", sourceLang, otherLangs, blocks };
}
