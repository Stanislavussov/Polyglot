import { ref } from "vue";
import { api } from "./api";
import { markStep } from "./first-steps";
import { me } from "./me-store";
import type { PathLanguage, PathPatch, PathPlan } from "./types";

/** What a change does to the plan, so the page shows it before the server has answered. */
export function patchedPlan(plan: PathPlan, patch: PathPatch): PathPlan {
  return {
    ...plan,
    minutes: patch.minutes ?? plan.minutes,
    steps: plan.steps.map((step) => ({ ...step, done: patch.steps?.includes(step.id) ?? step.done })),
    tasks: plan.tasks.map((task) =>
      task.id === "practice" && patch.practicedToday !== undefined
        ? { ...task, done: patch.practicedToday, count: patch.practicedToday ? 1 : 0 }
        : task,
    ),
  };
}

// One queue for every place that shows the plan: the page opened next must not read it before the last save has landed.
let saving: Promise<unknown> = Promise.resolve();

/** The first stage opened from the plan ticks the newcomer's step; an empty patch is enough for the server to know it. */
export function planBegun(lang: string): void {
  if (me.value?.firstSteps?.planBegun !== false) return;
  markStep("planBegun");
  // Lost on the way, the step only stays in the list: the next stage opened says it again.
  void api.savePath({ lang }).catch(() => undefined);
}

export function usePath() {
  const languages = ref<PathLanguage[] | null>(null);
  const failed = ref(false);
  let waiting = 0;

  async function load(): Promise<void> {
    await saving;
    await read();
  }

  async function read(): Promise<void> {
    failed.value = false;
    try {
      languages.value = (await api.path()).languages;
    } catch {
      failed.value = true;
    }
  }

  /** Shown as done at once, sent one after another; taken back with a message when a save fails. */
  function save(patch: PathPatch): Promise<unknown> {
    failed.value = false;
    languages.value =
      languages.value?.map((item) =>
        item.lang === patch.lang && item.plan ? { ...item, plan: patchedPlan(item.plan, patch) } : item,
      ) ?? null;
    waiting++;
    saving = saving.then(async () => {
      try {
        const answer = await api.savePath(patch);
        // An answer to an earlier tap must not undo the one after it.
        if (waiting === 1) languages.value = answer.languages;
      } catch {
        // Not `load`, which waits for this very save.
        await read();
        failed.value = true;
      } finally {
        waiting--;
      }
    });
    return saving;
  }

  async function beginner(lang: string): Promise<boolean> {
    failed.value = false;
    try {
      await api.levelStep(lang, "new");
      return true;
    } catch {
      failed.value = true;
      return false;
    }
  }

  /** After a test: the start page stops inviting to it, and the newcomer's list has it ticked. */
  async function levelFound(): Promise<void> {
    if (me.value) me.value.offersLevelTest = false;
    markStep("levelTested");
    await load();
  }

  return { languages, failed, load, save, beginner, levelFound };
}
