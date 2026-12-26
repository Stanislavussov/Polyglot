import { computed } from "vue";
import { api } from "./api";
import { t } from "./i18n";
import { keptToday } from "./kept-today";
import { me, refreshMe } from "./me-store";
import { PAGE_TITLE } from "./pages";
import { featureAccess } from "./paid-features";
import { toast } from "./toast";
import type { PageName } from "./types";

/** Up to the goal, a few days with an end in sight, or no plan at all. A short route is a stretch of the Ascent, kept with its plan. */
export type StudyWay = "ascent" | "short" | "free";

/** The whole Ascent is open to this learner; a few try it out. */
export const hasAscent = computed(() => featureAccess("path") === "ok");
export const hasShortRoute = computed(() => featureAccess("shortRoute") === "ok");
/** One way or the other there is a plan to study by. */
export const hasPlan = computed(() => hasAscent.value || hasShortRoute.value);

/**
 * They study by a plan. Whoever has the Ascent does until they choose otherwise; a short route alone is for everyone, so
 * nobody is taken along before they set out on one.
 */
export const followsPath = computed(() =>
  hasAscent.value ? me.value?.learnsByPath !== false : hasShortRoute.value && me.value?.learnsByPath === true,
);

/** What the plan's page is called: a learner without the Ascent never reads of it. */
export const pathTitle = computed(() => (hasAscent.value ? "web.learn.hub.path.title" : "web.short.title"));
export const pageTitle = (page: PageName): string => (page === "path" ? pathTitle.value : PAGE_TITLE[page]);

/** A short route was chosen and its length was not. The level may have to be found in between: a reload does not lose the choice. */
export const shortKept = keptToday<true>("web.path.short");

/** From an invitation to a short route: its page asks at once what the route needs, and nothing is chosen until the length is. */
export function startShort(): void {
  shortKept.write(true);
}

let sending: Promise<unknown> = Promise.resolve();
let latest = 0;

/** Shown at once; taken back with a message when it could not be stored. */
export function choosePath(on: boolean): Promise<void> {
  const learner = me.value;
  if (!learner) return Promise.resolve();
  const { learnsByPath, offersLevelTest, firstSteps } = learner;
  me.value = {
    ...learner,
    learnsByPath: on,
    // The level is found for the Path: without it nothing asks for the test.
    offersLevelTest: on && offersLevelTest,
    firstSteps: firstSteps && { ...firstSteps, planBegun: true, levelTested: on ? firstSteps.levelTested : null },
  };
  const turn = ++latest;
  const save = sending.then(async () => {
    try {
      await api.choosePath(on);
    } catch {
      if (turn !== latest) return;
      if (me.value) me.value = { ...me.value, learnsByPath, offersLevelTest, firstSteps };
      toast(t("web.common.error"));
      return;
    }
    // Whether the level is still to be found only the server knows.
    if (turn === latest) await refreshMe();
  });
  sending = save;
  return save;
}
