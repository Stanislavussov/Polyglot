import {
  type AccessId,
  FEATURE_GATES,
  type FeatureState,
  GROUPED_FEATURE_IDS,
  type GroupedFeatureId,
  groupedFeatureLabel,
  isPaidFeatureId,
  type PaidFeatureId,
  planIncludes,
} from "@polyglot/core/paid-features";
import {
  Camera,
  Crosshair,
  FlagTriangleRight,
  History,
  Languages,
  MessageCircleQuestion,
  Mic,
  MonitorPlay,
  Puzzle,
  Volume2,
} from "lucide-vue-next";
import { type Component, computed, ref } from "vue";
import { ApiError } from "./api";
import { t } from "./i18n";
import { ACTIVITY_GROUPS, GAMES } from "./learn-modes";
import { me, refreshMe } from "./me-store";
import { isTriedOut, wasOffered } from "./tried-out";
import type { PlanInfo, PlanOffer } from "./types";

// What decides how a paid button behaves, so that no component does:
// - which plan includes which feature is data, edited in the admin panel (`plan_feature_access`; Free is a plan like the
//   others). The server turns it, the person's role and what was opened for them into one state per feature;
// - `FEATURE_GATES` in core says what each state looks like and does, here and in the browser extension;
// - `PAID_FEATURES` says how each feature is drawn and called.

/**
 * The contract of every component that is a paid feature: it is told its state and, pressed while locked, it tells the
 * place its own id and does nothing else. The place answers with `showPlansFor`, which finds the rest by that id.
 */
export interface PaidFeatureProps {
  access: FeatureState;
}
export type PaidFeatureEmits = { locked: [id: PaidFeatureId] };

interface FeatureLook {
  icon: Component;
  label: string;
  short: string;
  about: string;
}

/** How each feature looks and is called wherever it is listed: the icon is the one on its own button. */
export const PAID_FEATURES: Record<PaidFeatureId, FeatureLook> = {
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
  photoTranslate: {
    icon: Camera,
    label: "web.plan.feature.photoTranslate",
    short: "web.paid.short.photoTranslate",
    about: "web.paid.about.photoTranslate",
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

/** What every plan has, each its own number of (null = no limit): never locked, so no button wears a gem for it. */
export type CountedFeatureId = "translations" | "extension";
export const COUNTED_FEATURES: Record<CountedFeatureId, FeatureLook & { of: (plan: PlanOffer) => number | null }> = {
  translations: {
    icon: Languages,
    label: "web.paid.short.translations",
    short: "web.paid.short.translations",
    about: "web.paid.about.translations",
    of: (plan) => plan.translationLimit,
  },
  extension: {
    icon: Puzzle,
    label: "web.plan.feature.extension",
    short: "web.paid.short.extension",
    about: "web.paid.about.extension",
    of: (plan) => plan.extensionDaily,
  },
};

/** Videos are the plans' own `video` line: a number of them, with a starter one on Free. */
type OpenedFeatureId = Exclude<GroupedFeatureId, "videos">;
const isOpenedFeature = (id: GroupedFeatureId): id is OpenedFeatureId => id !== "videos";
const OPENED_FEATURE_IDS = GROUPED_FEATURE_IDS.filter(isOpenedFeature);

const PAGE_ICONS = new Map<string, Component>(
  [...GAMES, ...ACTIVITY_GROUPS.flatMap(({ modes }) => modes)].map(({ page, icon }) => [page, icon]),
);

/** Those with no tile among the games and activities. */
const ABOUT: Partial<Record<OpenedFeatureId, string>> = {
  photo: "web.paid.about.photo",
  shortRoute: "web.short.text",
};

/** Games and activities look and are called as their tiles do. */
const OPENED_FEATURES = Object.fromEntries(
  OPENED_FEATURE_IDS.map((id) => {
    const label = groupedFeatureLabel(id);
    const about = ABOUT[id] ?? `web.learn.hub.${id}.desc`;
    const icon = PAGE_ICONS.get(id) ?? (id === "photo" ? Camera : FlagTriangleRight);
    return [id, { icon, label, short: label, about }];
  }),
) as Record<OpenedFeatureId, FeatureLook>;

/** Every line the plans' table can have. */
export type PlanRowId = PaidFeatureId | CountedFeatureId | OpenedFeatureId;
export const PLAN_ROWS: Record<PlanRowId, FeatureLook> = { ...PAID_FEATURES, ...COUNTED_FEATURES, ...OPENED_FEATURES };

const isOpened = (id: PlanRowId): id is OpenedFeatureId => id in OPENED_FEATURES;

/** The lines worth reading: a game that every plan has, or none, says nothing about what to buy. */
export function planRows(plans: readonly PlanOffer[]): PlanRowId[] {
  const differs = (id: PlanRowId) => new Set(plans.map((plan) => plan.features.includes(id))).size > 1;
  return (Object.keys(PLAN_ROWS) as PlanRowId[]).filter((id) => !isOpened(id) || differs(id));
}

export const isCounted = (id: PlanRowId): id is CountedFeatureId => id in COUNTED_FEATURES;

/** The games and activities a plan has while some other does not. */
export function openedIn(plan: PlanOffer, plans: readonly PlanOffer[]): PlanRowId[] {
  return planRows(plans).filter((id) => isOpened(id) && plan.features.includes(id));
}

/** What a plan gives of it: yes or no, or a number (null = no limit). */
export function planGives(plan: PlanOffer, id: PlanRowId): boolean | number | null {
  if (isCounted(id)) return COUNTED_FEATURES[id].of(plan);
  return isOpened(id) ? plan.features.includes(id) : planIncludes(plan, id);
}

/**
 * Open until the server has said otherwise: the routes check again, and a wrong lock is worse than a late one. Only what
 * is still being tried out waits for the answer, or it would show itself to everybody for a moment; whoever had it on the
 * last visit has it at once.
 */
export function featureAccess(id: AccessId): FeatureState {
  return me.value?.access?.[id] ?? (isTriedOut(id) && !wasOffered(id) ? "off" : "ok");
}

/**
 * A card keeps the lock it was made with, and the translation history keeps the card for weeks: once the plan or the role
 * has opened the feature, that lock is out of date.
 */
export function currentState(id: PaidFeatureId, kept: FeatureState): FeatureState {
  // "off" too: a lock on what is switched off for everybody would offer plans that do not have it.
  const now = me.value?.access?.[id];
  return kept === "locked" && (now === "ok" || now === "off") ? now : kept;
}

/**
 * True when a feature pressed as locked is in fact open: bought in the bot, or by a code, while this page stood open. Every
 * lock on the page follows. The page used to reload here instead, which took the card away and looked like a freeze.
 */
export async function openedMeanwhile(id: PlanRowId, plan: PlanInfo): Promise<boolean> {
  if (isCounted(id) || !plan.current.features.includes(id)) return false;
  await refreshMe();
  return me.value?.access?.[id] === "ok";
}

/** For lists of many entries (menus, tiles): the feature to buy before this entry opens, or null when it opens. */
export function needsPlan(id: AccessId | undefined): PlanRowId | null {
  if (!id || !FEATURE_GATES[featureAccess(id)].opensPlans) return null;
  return id === "videos" ? "video" : id;
}

/** For a component that is one paid feature: it draws `gate`, and every press goes through `press`. */
export function usePaidFeature(id: PaidFeatureId, access: () => FeatureState, onLocked: (id: PaidFeatureId) => void) {
  const gate = computed(() => FEATURE_GATES[currentState(id, access())]);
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
export const plansFor = ref<PlanRowId | null>(null);

export function showPlansFor(id: PlanRowId): void {
  plansFor.value = id;
}

/** A link from outside the page, the browser extension's, names the feature it is about: `/plan/?feature=etymology`. */
export function planRowIn(search: string): PlanRowId | null {
  const id = new URLSearchParams(search).get("feature");
  return id !== null && Object.hasOwn(PLAN_ROWS, id) ? (id as PlanRowId) : null;
}

/** Which feature the server refused, or null when the failure is about something else. */
export function lockedFeature(error: unknown): PaidFeatureId | null {
  if (!(error instanceof ApiError) || error.code !== "feature_locked") return null;
  return isPaidFeatureId(error.body.feature) ? error.body.feature : null;
}
