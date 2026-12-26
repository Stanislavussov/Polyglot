import { ref } from "vue";
import { api } from "./api";
import { markStep } from "./first-steps";
import { me } from "./me-store";
import type { CheckupAnswer, PathLanguage, PathPatch, PathPlan } from "./types";

/** What a change does to the plan, so the page shows it before the server has answered. */
export function patchedPlan(plan: PathPlan, patch: PathPatch): PathPlan {
  return {
    ...plan,
    minutes: patch.minutes ?? plan.minutes,
    started: patch.started ?? plan.started,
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

/** `known`: what to show until the server has answered. */
export function usePath(known: PathLanguage[] | null = null) {
  const languages = ref<PathLanguage[] | null>(known);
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

  /** Without a word when it fails: what is on the page still stands. */
  async function refresh(): Promise<void> {
    if (!languages.value) return;
    await saving;
    const fresh = await api.path().catch(() => null);
    // A tap made meanwhile is newer than this answer.
    if (fresh && waiting === 0) languages.value = fresh.languages;
  }

  /** Shown as done at once, sent one after another; taken back with a message when a save fails. */
  function change(
    lang: string,
    show: (plan: PathPlan) => PathPlan,
    send: () => Promise<{ languages: PathLanguage[] }>,
  ): Promise<unknown> {
    failed.value = false;
    languages.value =
      languages.value?.map((item) => (item.lang === lang && item.plan ? { ...item, plan: show(item.plan) } : item)) ??
      null;
    waiting++;
    saving = saving.then(async () => {
      try {
        const answer = await send();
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

  const save = (patch: PathPatch): Promise<unknown> =>
    change(
      patch.lang,
      (plan) => patchedPlan(plan, patch),
      () => api.savePath(patch),
    );

  const answerCheckup = (lang: string, day: string, answer: CheckupAnswer): Promise<unknown> =>
    change(
      lang,
      (plan) => ({ ...plan, checkup: null }),
      () => api.answerCheckup(lang, day, answer),
    );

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

  return { languages, failed, load, refresh, save, answerCheckup, beginner, levelFound };
}
