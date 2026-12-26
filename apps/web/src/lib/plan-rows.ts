import {
  GROUPED_FEATURE_IDS,
  type GroupedFeatureId,
  groupedFeatureLabel,
  type PaidFeatureId,
  planIncludes,
} from "@polyglot/core/paid-features";
import type { PlanOffer } from "./types";

/** What every plan has, each its own number of (null = no limit): never locked, so no button wears a gem for it. */
export type CountedFeatureId = "translations" | "extension";
/** Videos are the plans' own `video` line: a number of them, with a starter one on Free. */
export type OpenedFeatureId = Exclude<GroupedFeatureId, "videos">;
/** Every line the plans' table can have. */
export type PlanRowId = PaidFeatureId | CountedFeatureId | OpenedFeatureId;

/** Text keys. */
interface RowWords {
  label: string;
  short: string;
  about: string;
}

const featureWords = (id: PaidFeatureId): RowWords => ({
  label: `web.plan.feature.${id}`,
  short: `web.paid.short.${id}`,
  about: `web.paid.about.${id}`,
});

const PAID_WORDS: Record<PaidFeatureId, RowWords> = {
  video: { ...featureWords("video"), label: "web.plan.video" },
  clarification: featureWords("clarification"),
  pronunciation: featureWords("pronunciation"),
  voiceInput: featureWords("voiceInput"),
  photoTranslate: featureWords("photoTranslate"),
  mentor: featureWords("mentor"),
  etymology: featureWords("etymology"),
};

const COUNTED: Record<CountedFeatureId, RowWords & { of: (plan: PlanOffer) => number | null }> = {
  translations: {
    label: "web.paid.short.translations",
    short: "web.paid.short.translations",
    about: "web.paid.about.translations",
    of: (plan) => plan.translationLimit,
  },
  extension: {
    label: "web.plan.feature.extension",
    short: "web.paid.short.extension",
    about: "web.paid.about.extension",
    of: (plan) => plan.extensionDaily,
  },
};

const isOpenedFeature = (id: GroupedFeatureId): id is OpenedFeatureId => id !== "videos";

/** Those with no tile among the games and activities. */
const ABOUT: Partial<Record<OpenedFeatureId, string>> = {
  photo: "web.paid.about.photo",
  shortRoute: "web.short.text",
};

/** Games and activities are called as their tiles are. */
const OPENED = Object.fromEntries(
  GROUPED_FEATURE_IDS.filter(isOpenedFeature).map((id) => {
    const label = groupedFeatureLabel(id);
    const about = ABOUT[id] ?? `web.learn.hub.${id}.desc`;
    return [id, { label, short: label, about }];
  }),
) as Record<OpenedFeatureId, RowWords>;

/** What each line of the plans says, in the order of the table. */
export const PLAN_ROWS: Record<PlanRowId, RowWords> = { ...PAID_WORDS, ...COUNTED, ...OPENED };

const isOpened = (id: PlanRowId): id is OpenedFeatureId => id in OPENED;
export const isCounted = (id: PlanRowId): id is CountedFeatureId => id in COUNTED;

/** The lines worth reading: a game that every plan has, or none, says nothing about what to buy. */
export function planRows(plans: readonly PlanOffer[]): PlanRowId[] {
  const differs = (id: PlanRowId) => new Set(plans.map((plan) => plan.features.includes(id))).size > 1;
  return (Object.keys(PLAN_ROWS) as PlanRowId[]).filter((id) => !isOpened(id) || differs(id));
}

/** The games and activities a plan has while some other does not. */
export function openedIn(plan: PlanOffer, plans: readonly PlanOffer[]): PlanRowId[] {
  return planRows(plans).filter((id) => isOpened(id) && plan.features.includes(id));
}

/** What a plan gives of it: yes or no, or a number (null = no limit). */
export function planGives(plan: PlanOffer, id: PlanRowId): boolean | number | null {
  if (isCounted(id)) return COUNTED[id].of(plan);
  return isOpened(id) ? plan.features.includes(id) : planIncludes(plan, id);
}

/** A link from outside the page, the browser extension's, names the feature it is about: `/plan/?feature=etymology`. */
export function planRowIn(search: string): PlanRowId | null {
  const id = new URLSearchParams(search).get("feature");
  return id !== null && Object.hasOwn(PLAN_ROWS, id) ? (id as PlanRowId) : null;
}
