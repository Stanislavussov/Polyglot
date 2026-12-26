import { computed } from "vue";
import { api } from "./api";
import { t } from "./i18n";
import { me, refreshMe } from "./me-store";
import { featureAccess } from "./paid-features";
import { toast } from "./toast";

/** Up to the goal, a few days with an end in sight, or no plan at all. A short route is a stretch of the Ascent, kept with its plan. */
export type StudyWay = "ascent" | "short" | "free";

/** The Path is open to this learner, and they did not choose to study without it. */
export const followsPath = computed(() => featureAccess("path") === "ok" && me.value?.learnsByPath !== false);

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
