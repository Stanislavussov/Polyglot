import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import type { MemeTalkConfig } from "../../ports/settings.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { learnerDay } from "../entitlements/learner-day.js";
import { dailyAllowance, type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { MEME_TALK_DAILY_CEILING } from "./config.js";
import { MEMES } from "./memes.js";
import { askMemeReview } from "./prompt.js";
import type { MemeAnswer } from "./types.js";

const LANGUAGE = "en";
const DEFAULT_LEVEL = "B1";

export interface MemeTalkDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export interface MemeTalkRequest {
  user: QuotaSubject;
  id: string;
  description: string;
}

export type MemeTalkOutcome = MemeAnswer | { status: "not_found" } | { status: "limit"; resetAt: Date };

/** How many descriptions this learner may give per day. A plan missing from the table gets 0. */
export function memeTalkLimit(user: QuotaSubject, config: Pick<MemeTalkConfig, "dailyByPlan">): number {
  return dailyAllowance(user, config.dailyByPlan, MEME_TALK_DAILY_CEILING);
}

/** One description of a meme, compared with what we wrote about the picture ourselves: no model has to look at it. */
export async function describeMeme(request: MemeTalkRequest, deps: MemeTalkDeps): Promise<MemeTalkOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user, id } = request;
  const description = request.description.trim();

  const meme = MEMES.find((one) => one.id === id);
  const settings = await deps.users.getSettings(user.id);
  if (!meme || !settings?.learningLangs.includes(LANGUAGE)) return { status: "not_found" };

  const config = await deps.settings.getMemeTalkConfig();
  const day = learnerDay(settings);
  const used = await deps.translationRequests.countRequestsInWindow(user.id, "[memeTalk]", day.start);
  if (used >= memeTalkLimit(user, config)) {
    log("limit.reached", { userId: user.id, reason: "meme_talk", channel: "web" });
    return { status: "limit", resetAt: day.end };
  }

  const levels = await deps.users.getLanguageLevels(user.id);
  const level = levels.find(({ languageCode }) => languageCode === LANGUAGE)?.proficiencyLevel ?? DEFAULT_LEVEL;
  const review = await askMemeReview(
    deps.ai,
    { meme, description, level, interfaceLang: settings.interfaceLang },
    {
      model: config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan)),
      userId: user.id,
    },
  );
  await recordAiUsage(deps, user.id, "memeTalk", 0, LANGUAGE);

  const status = !review.isEnglish ? "other_language" : review.isAboutPicture ? "described" : "off_picture";
  log("meme_talk.completed", {
    status,
    meme: id,
    level,
    chars: description.length,
    fixes: review.fixes.length,
    ms: Date.now() - startedAt,
  });
  if (status === "other_language") return { status };
  const { comment, fixes, natural, words } = review;
  return { status, comment, fixes, natural, words };
}
