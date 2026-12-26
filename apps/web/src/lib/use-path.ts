import { ref } from "vue";
import { api } from "./api";
import { markStep } from "./first-steps";
import { me } from "./me-store";
import type { PathLanguage, PathPatch, PathPlan, PathTask } from "./types";

/** What a change does to the plan, so the page shows it before the server has answered. */
export function patchedPlan(plan: PathPlan, patch: PathPatch): PathPlan {
  const practised = (tasks: PathTask[]) =>
    tasks.map((task) =>
      task.id === "practice" && patch.practicedToday !== undefined
        ? { ...task, done: patch.practicedToday, count: patch.practicedToday ? 1 : 0 }
        : task,
    );
  // Another pace is another day: how much of it is done is counted anew, by the server's own rule.
  const paced = plan.arrivals.find(({ minutes }) => minutes === patch.minutes);
  // Half-way, another length keeps the days walked.
  const walked = plan.short?.over === false ? plan.short : { day: 1, over: false, practised: [] };
  const short = patch.short && { ...walked, days: patch.short, day: Math.min(patch.short, walked.day) };
  return {
    ...plan,
    short: short === undefined ? plan.short : short,
    minutes: patch.minutes ?? plan.minutes,
    started: patch.started ?? plan.started,
    note: patch.note === undefined ? plan.note : patch.note || null,
    stages: plan.stages.map((stage) => ({
      ...stage,
      skills: stage.skills.map((skill) =>
        skill.id === patch.skill?.id ? { ...skill, done: patch.skill.done } : skill,
      ),
    })),
    arrivals: plan.arrivals.map((pace) => ({ ...pace, tasks: practised(pace.tasks) })),
    tasks: practised(paced?.tasks ?? plan.tasks),
  };
}

// One queue for every place that shows the plan: the page opened next must not read it before the last save has landed.
let saving: Promise<unknown> = Promise.resolve();

/** Every change made so far has reached the server, or failed to. */
export const pathSaved = (): Promise<unknown> => saving;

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
  function save(patch: PathPatch): Promise<unknown> {
    failed.value = false;
    languages.value =
      languages.value?.map((item) =>
        item.lang === patch.lang && item.plan
          ? {
              ...item,
              // The steps of another level are the server's to tell; the choice itself shows at once.
              level: item.level && patch.level !== undefined ? { ...item.level, from: patch.level } : item.level,
              plan: patchedPlan(item.plan, patch),
            }
          : item,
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

  /** The plan stands meanwhile: the advice comes when it comes, and a failure is nobody's concern but the server's. */
  async function askAdvice(lang: string): Promise<void> {
    await saving;
    const fresh = await api.pathAdvice(lang).catch(() => null);
    if (fresh && waiting === 0) languages.value = fresh.languages;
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

  return { languages, failed, load, refresh, save, askAdvice, beginner, levelFound };
}
