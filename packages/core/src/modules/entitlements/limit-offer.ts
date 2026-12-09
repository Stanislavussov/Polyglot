import type { PlanLimitConfig, SettingsPort } from "../../ports/settings.port.js";
import type { Subscription, SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import type { I18nKey } from "../i18n/types.js";
import { getMonthlyWindowReset } from "../rate-limit/rate-limit.service.js";
import { decidePurchase, purchasableLadder } from "../subscriptions/purchase.js";
import { isTrial } from "../subscriptions/trial.js";
import { dailyAiCredits } from "./quota.js";

/**
 * Every allowance a learner can run out of. The three talk kinds are one allowance
 * with three windows (`MinutesWindow`): the copy differs, since a one-off taste and a
 * trial pool do not come back on the 1st.
 */
export type LimitKind =
  | "translations"
  | "aiCredits"
  | "mentor"
  | "grammarCheck"
  | "video"
  | "talkMonth"
  | "talkOnce"
  | "talkTrial"
  | "dailyCeiling";

/**
 * How a refusal speaks (Task 91 §3.3): `upgrade` shows the plans to someone who has
 * not paid; `gentle` thanks a paying learner and only mentions the bigger plan;
 * `rest` sells nothing, because nothing the learner can buy gives more.
 */
export type LimitOffer = "upgrade" | "gentle" | "rest";

export interface LimitOfferInput {
  kind: LimitKind;
  plan: SubscriptionPlan;
  active: Pick<Subscription, "provider"> | null;
  catalog: PlanLimitConfig[];
  /** The conversation pool by plan; needed for the talk kinds only. */
  talkMinutes?: Record<string, number | null>;
  /** The allowance just reached, when it is not the plan's own (a trial's talk pool). */
  reached?: number;
}

/** null = unlimited. */
function allowance(kind: LimitKind, plan: PlanLimitConfig, talkMinutes: Record<string, number | null>): number | null {
  switch (kind) {
    case "translations":
      return plan.translationLimit;
    case "aiCredits":
      return dailyAiCredits(plan);
    case "mentor":
      return plan.mentorDailyLimit;
    case "grammarCheck":
      return plan.grammarCheckDailyLimit === null ? null : Math.max(0, plan.grammarCheckDailyLimit);
    case "video":
      return plan.videoWindow === "none" ? 0 : plan.videoLimit;
    case "talkMonth":
    case "talkOnce":
    case "talkTrial": {
      const minutes = talkMinutes[plan.name];
      return minutes === undefined ? 0 : minutes;
    }
    case "dailyCeiling":
      return 0;
  }
}

export function resolveLimitOffer(input: LimitOfferInput): LimitOffer {
  // The ceiling is the same operational guard on every plan: a bigger plan never lifts it.
  if (input.kind === "dailyCeiling") return "rest";
  const talkMinutes = input.talkMinutes ?? {};
  const own = input.catalog.find((plan) => plan.name === input.plan);
  const reached = input.reached ?? (own ? allowance(input.kind, own, talkMinutes) : 0);
  if (reached === null) return "rest";

  const lifts = purchasableLadder(input.catalog).some((plan) => {
    if (!decidePurchase(input.catalog, input.plan, input.active, plan.name).ok) return false;
    const bigger = allowance(input.kind, plan, talkMinutes);
    return bigger === null || bigger > reached;
  });
  if (!lifts) return "rest";
  // A period earned on the goal ladder counts as paying: that learner has earned the warm tone.
  return input.active && !isTrial(input.active) ? "gentle" : "upgrade";
}

export interface LimitOfferPorts {
  settings: Pick<SettingsPort, "getPlanLimits" | "getConversationConfig">;
  subscriptions?: Pick<SubscriptionRepository, "findActiveByUser">;
}

/** The ports a channel's refusal reads, read only when a limit was actually reached. */
export async function loadLimitOffer(
  ports: LimitOfferPorts,
  user: { id: number; subscriptionPlan: SubscriptionPlan },
  kind: LimitKind,
  reached?: number,
): Promise<LimitOffer> {
  if (kind === "dailyCeiling") return "rest";
  const talk = kind === "talkMonth" || kind === "talkOnce" || kind === "talkTrial";
  const [catalog, active, conversation] = await Promise.all([
    ports.settings.getPlanLimits(),
    ports.subscriptions?.findActiveByUser(user.id) ?? null,
    talk ? ports.settings.getConversationConfig() : null,
  ]);
  return resolveLimitOffer({
    kind,
    plan: user.subscriptionPlan,
    active,
    catalog,
    ...(conversation ? { talkMinutes: conversation.minutesPerMonth } : {}),
    ...(reached === undefined ? {} : { reached }),
  });
}

/**
 * When the allowance comes back as a whole: only the calendar-month pools have one moment.
 * The daily kinds count a rolling 24 hours, so each use comes back 24 hours after it was
 * made — "in 24 hours" would promise a wait that is usually shorter, and the copy says
 * "gradually" instead. Free's taste and the trial's pool never come back.
 */
export function limitResetAt(kind: LimitKind, now: Date = new Date()): Date | null {
  switch (kind) {
    case "translations":
    case "video":
    case "talkMonth":
      return getMonthlyWindowReset(now);
    case "aiCredits":
    case "mentor":
    case "grammarCheck":
    case "dailyCeiling":
    case "talkOnce":
    case "talkTrial":
      return null;
  }
}

const FACT_KEYS: Record<LimitKind, I18nKey> = {
  translations: "web.limit.fact.translations",
  aiCredits: "web.limit.fact.aiCredits",
  mentor: "web.limit.fact.mentor",
  grammarCheck: "web.limit.fact.grammarCheck",
  video: "web.limit.fact.video",
  talkMonth: "web.limit.fact.talkMonth",
  talkOnce: "web.limit.fact.talkOnce",
  talkTrial: "web.limit.fact.talkTrial",
  dailyCeiling: "web.limit.fact.dailyCeiling",
};

const TAIL_KEYS: Record<LimitOffer, I18nKey> = {
  upgrade: "web.limit.tail.upgrade",
  gentle: "web.limit.tail.gentle",
  rest: "web.limit.tail.rest",
};

/**
 * The sentences a refusal is made of: the limit's own fact (its noun and agreement live
 * there) and the tone's tail. Kept under `web.` so the web app — which takes only those
 * strings, not core's code — mirrors this pairing in `apps/web/src/lib/limit.ts`.
 */
/** Pools that never come back. Not "no reset time": a rolling day has none to name, yet refills. */
const ONE_OFF_KINDS: ReadonlySet<LimitKind> = new Set(["talkOnce", "talkTrial"]);

export function limitCopyKeys(kind: LimitKind, offer: LimitOffer): { fact: I18nKey; tail: I18nKey } {
  // "Don't want to wait?" is wrong for a pool that does not come back.
  return {
    fact: FACT_KEYS[kind],
    tail: offer === "upgrade" && ONE_OFF_KINDS.has(kind) ? "web.limit.tail.upgradeOnce" : TAIL_KEYS[offer],
  };
}
