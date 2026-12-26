import { FEATURE_GATES, type FeatureState, type PaidFeatureId } from "@polyglot/core/paid-features";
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
import { type Component, computed } from "vue";
import type { PlanRowId } from "../lib/plan-rows";
import { client } from "./client";
import { t } from "./i18n";
import { MODE_ICON } from "./learn-icons";

// What decides how a paid button behaves, so that no component does:
// - which plan includes which feature is data, edited in the admin panel (`plan_feature_access`; Free is a plan like the
//   others). The server turns it, the person's role and what was opened for them into one state per feature;
// - `FEATURE_GATES` in core says what each state looks like and does, here and in the browser extension;
// - `PLAN_ROWS` in `lib/plan-rows.ts` says how each feature is called, `PLAN_ROW_ICON` here how it is drawn.

/**
 * The contract of every component that is a paid feature: it is told its state and, pressed while locked, it tells the
 * place its own id and does nothing else. The place answers with `showPlansFor`, which finds the rest by that id.
 */
export interface PaidFeatureProps {
  access: FeatureState;
}
export type PaidFeatureEmits = { locked: [id: PaidFeatureId] };

/** The picture of each line of the plans: a feature wears the one on its own button, a game the one on its tile. */
export const PLAN_ROW_ICON: Record<PlanRowId, Component> = {
  ...MODE_ICON,
  video: MonitorPlay,
  clarification: Crosshair,
  pronunciation: Volume2,
  voiceInput: Mic,
  photoTranslate: Camera,
  mentor: MessageCircleQuestion,
  etymology: History,
  translations: Languages,
  extension: Puzzle,
  photo: Camera,
  path: FlagTriangleRight,
  shortRoute: FlagTriangleRight,
};

export const featureAccess = client.access.of;
export const currentState = client.access.current;
export const needsPlan = client.access.needsPlan;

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
export const plansFor = computed(() => client.offers.get().feature);
export const showPlansFor = client.offers.show;
export const closePlans = client.offers.close;
