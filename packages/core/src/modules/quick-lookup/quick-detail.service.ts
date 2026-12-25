import { logEvent as defaultLogEvent, errorFields } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import type { EncyclopediaPort } from "../../ports/encyclopedia.port.js";
import type { FeatureAccessPort } from "../../ports/feature-access.port.js";
import type { PromoRepository } from "../../ports/promo.repository.js";
import type { QuickDetail, QuickDetailRepository } from "../../ports/quick-detail.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { learnerDay } from "../entitlements/learner-day.js";
import { type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { cleanContext, contextKeyOf } from "./lookup-context.js";
import { couldBeWrittenIn } from "./lookup-languages.js";
import { type DetailSectionId, SECTION_FEATURES } from "./lookup-sections.js";
import { askQuickDetail } from "./quick-detail.prompt.js";
import { type LookupRejection, readSelection } from "./quick-lookup.service.js";
import { spentAllowance } from "./quick-lookup-allowance.js";

export interface QuickDetailRequest {
  user: QuotaSubject;
  text: string;
  /** The language the lookup found for this word. */
  sourceLang: string;
  section: DetailSectionId;
  context?: string;
}

export interface QuickDetailDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings">;
  featureAccess: Pick<FeatureAccessPort, "listFeatures">;
  grants: Pick<PromoRepository, "listOpenGrants">;
  quickDetails: QuickDetailRepository;
  encyclopedia: EncyclopediaPort;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export type QuickDetailOutcome =
  | ({ status: "done"; lang: string } & QuickDetail)
  | LookupRejection
  | { status: "locked" }
  | { status: "unknown_word" }
  | { status: "limit"; limit: number; resetAt: Date };

/**
 * One section of the extension's card, in the reader's own language. "What is it" joins two sources:
 * the model says what the word means in this very sentence, the encyclopedia brings the facts.
 */
export async function runQuickDetail(request: QuickDetailRequest, deps: QuickDetailDeps): Promise<QuickDetailOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user, section, sourceLang } = request;

  const selection = readSelection(request.text);
  if (typeof selection !== "string") return selection;
  const text = selection;
  // The answer is shared under this language, so a made-up one must not become a key.
  if (!/^[a-z]{2,3}$/.test(sourceLang) || !couldBeWrittenIn(text, sourceLang)) return { status: "unknown_word" };

  const feature = SECTION_FEATURES[section];
  if (feature && !(await deps.featureAccess.listFeatures(user)).has(feature)) return { status: "locked" };

  const context = cleanContext(request.context, text);
  const settings = await deps.users.getSettings(user.id);
  const lang = settings?.nativeLang ?? "en";
  const key = { text, sourceLang, section, lang, contextKey: contextKeyOf(context) };
  const done = (origin: "shared" | "encyclopedia" | "ai", detail: QuickDetail): QuickDetailOutcome => {
    log("quick_detail.completed", { origin, section, sourceLang, lang, ms: Date.now() - startedAt });
    return { status: "done", lang, ...detail };
  };
  const share = (detail: QuickDetail) =>
    // A failed write costs the next reader one AI call, never this reader their answer.
    deps.quickDetails.save(key, detail).catch((err: unknown) => {
      log("quick_detail.share_failed", errorFields(err), "warn");
    });

  const shared = await deps.quickDetails.find(key);
  if (shared) return done("shared", shared);

  // Without a sentence the word's own article is as good a guess as the model's, and costs nothing.
  const direct = section === "about" && !context ? await deps.encyclopedia.find(text, sourceLang, lang) : null;
  if (direct?.summary) {
    const detail = { lines: [], article: direct };
    await share(detail);
    return done("encyclopedia", detail);
  }

  const config = await deps.settings.getQuickLookupConfig();
  const spent = await spentAllowance(deps.translationRequests, user, config, learnerDay(settings), deps.grants);
  if (spent) {
    log("limit.reached", { userId: user.id, reason: "quick_lookup", channel: "extension" });
    return spent;
  }
  const model = config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan));
  const reply = await askQuickDetail(deps.ai, { text, sourceLang, section, lang, context, model, userId: user.id });
  await recordAiUsage(deps, user.id, "quickLookup", 0, sourceLang, [lang]);
  if (!reply) return { status: "unknown_word" };

  const named =
    section === "about" && reply.wikiTitle ? await deps.encyclopedia.find(reply.wikiTitle, "en", lang) : null;
  const detail = { lines: reply.lines, article: named ?? direct };
  await share(detail);
  return done("ai", detail);
}
