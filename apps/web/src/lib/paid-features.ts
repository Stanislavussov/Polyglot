import { type FeatureState, isPaidFeatureId, type PaidFeatureId } from "@polyglot/core/paid-features";
import { Crosshair, History, MessageCircleQuestion, Mic, MonitorPlay, Volume2 } from "lucide-vue-next";
import { type Component, computed, ref } from "vue";
import { ApiError } from "./api";
import { t } from "./i18n";
import { me } from "./me-store";

// What decides how a paid button behaves, so that no component does:
// - which plan includes which feature is data, edited in the admin panel (`plan_feature_access`; Free is a plan like the
//   others). The server turns it, the person's role and what was opened for them into one state per feature;
// - `FEATURE_GATES` says what each state looks like and does;
// - `PAID_FEATURES` says how each feature is drawn and called.

export interface FeatureGate {
  shown: boolean;
  /** Wears the gem and says "Paid plan" to a screen reader. */
  gem: boolean;
  /** Pressed, it opens the plans instead of acting. */
  opensPlans: boolean;
}

/** One line per state: a state added in core does not compile until it has its line here. */
export const FEATURE_GATES: Record<FeatureState, FeatureGate> = {
  ok: { shown: true, gem: false, opensPlans: false },
  locked: { shown: true, gem: true, opensPlans: true },
  off: { shown: false, gem: false, opensPlans: false },
};

/**
 * The contract of every component that is a paid feature: it is told its state and, pressed while locked, it tells the
 * place its own id and does nothing else. The place answers with `showPlansFor`, which finds the rest by that id.
 */
export interface PaidFeatureProps {
  access: FeatureState;
}
export type PaidFeatureEmits = { locked: [id: PaidFeatureId] };

/** How each feature looks and is called wherever it is listed: the icon is the one on its own button. */
export const PAID_FEATURES: Record<PaidFeatureId, { icon: Component; label: string; short: string; about: string }> = {
  video: { icon: MonitorPlay, label: "web.plan.video", short: "web.paid.short.video", about: "web.paid.about.video" },
  clarification: {
    icon: Crosshair,
    label: "web.plan.feature.clarification",
    short: "web.paid.short.clarification",
    about: "web.paid.about.clarification",
  },
  pronunciation: {
    icon: Volume2,
    label: "web.plan.feature.pronunciation",
    short: "web.paid.short.pronunciation",
    about: "web.paid.about.pronunciation",
  },
  voiceInput: {
    icon: Mic,
    label: "web.plan.feature.voiceInput",
    short: "web.paid.short.voiceInput",
    about: "web.paid.about.voiceInput",
  },
  mentor: {
    icon: MessageCircleQuestion,
    label: "web.plan.feature.mentor",
    short: "web.paid.short.mentor",
    about: "web.paid.about.mentor",
  },
  etymology: {
    icon: History,
    label: "web.plan.feature.etymology",
    short: "web.paid.short.etymology",
    about: "web.paid.about.etymology",
  },
};

/** Open until the server has said otherwise: the routes check again, and a wrong lock is worse than a late one. */
export function featureAccess(id: PaidFeatureId): FeatureState {
  return me.value?.access?.[id] ?? "ok";
}

/** For lists of many entries (menus, tiles): the feature to buy before this entry opens, or null when it opens. */
export function needsPlan(id: PaidFeatureId | undefined): PaidFeatureId | null {
  return id && FEATURE_GATES[featureAccess(id)].opensPlans ? id : null;
}

/** For a component that is one paid feature: it draws `gate`, and every press goes through `press`. */
export function usePaidFeature(id: PaidFeatureId, access: () => FeatureState, onLocked: (id: PaidFeatureId) => void) {
  const gate = computed(() => FEATURE_GATES[access()]);
  return {
    gate,
    nameOf: (action: string) => (gate.value.gem ? `${action}. ${t("web.explore.locked")}` : action),
    press(use: () => unknown): void {
      if (gate.value.opensPlans) onLocked(id);
      else use();
    },
  };
}

/** The feature whose plans are on screen; the shell's one sheet shows it, whatever page the button is on. */
export const plansFor = ref<PaidFeatureId | null>(null);

export function showPlansFor(id: PaidFeatureId): void {
  plansFor.value = id;
}

/** Which feature the server refused, or null when the failure is about something else. */
export function lockedFeature(error: unknown): PaidFeatureId | null {
  if (!(error instanceof ApiError) || error.code !== "feature_locked") return null;
  return isPaidFeatureId(error.body.feature) ? error.body.feature : null;
}
