import { patchedPlan } from "../lib/patched-plan";
import type { PathLanguage, PathPatch } from "../lib/types";
import type { Api } from "./api";
import type { FirstSteps } from "./first-steps";
import type { Learner } from "./learner";
import type { Queue } from "./queue";
import { createStore, type Store } from "./store";

export interface PlansPorts {
  api: Pick<Api, "path" | "savePath" | "pathAdvice" | "levelStep">;
  firstSteps: Pick<FirstSteps, "mark">;
  learner: Pick<Learner, "get" | "change">;
  /** One for every place that shows the plan: the page opened next must not read it before the last save has landed. */
  planQueue: Queue;
}

export interface Plans extends Store<{ languages: PathLanguage[] | null; failed: boolean }> {
  load: () => Promise<void>;
  /** Without a word when it fails: what is on the page still stands. */
  refresh: () => Promise<void>;
  /** Shown as done at once, sent one after another; taken back with a message when a save fails. */
  save: (patch: PathPatch) => Promise<void>;
  /** The plan stands meanwhile: the advice comes when it comes, and a failure is nobody's concern but the server's. */
  askAdvice: (lang: string) => Promise<void>;
  /** False when it could not be stored. */
  beginner: (lang: string) => Promise<boolean>;
  /** After a test: the start page stops inviting to it, and the newcomer's list has it ticked. */
  levelFound: () => Promise<void>;
}

/** The learner's plans, by language. `known`: what to show until the server has answered. */
export function createPlans(ports: PlansPorts, known: PathLanguage[] | null = null): Plans {
  const { api, firstSteps, learner, planQueue } = ports;
  const { get, set, subscribe } = createStore<ReturnType<Plans["get"]>>({ languages: known, failed: false });
  let waiting = 0;

  async function read(): Promise<void> {
    set({ failed: false });
    try {
      set({ languages: (await api.path()).languages });
    } catch {
      set({ failed: true });
    }
  }

  async function load(): Promise<void> {
    await planQueue.settled();
    await read();
  }

  async function bring(ask: () => Promise<{ languages: PathLanguage[] }>): Promise<void> {
    await planQueue.settled();
    const fresh = await ask().catch(() => null);
    // A tap made meanwhile is newer than this answer.
    if (fresh && waiting === 0) set({ languages: fresh.languages });
  }

  return {
    get,
    subscribe,
    load,
    refresh: async () => {
      if (get().languages) await bring(() => api.path());
    },
    askAdvice: (lang) => bring(() => api.pathAdvice(lang)),
    save(patch) {
      const { languages } = get();
      set({
        failed: false,
        languages:
          languages?.map((item) =>
            item.lang === patch.lang && item.plan
              ? {
                  ...item,
                  // The steps of another level are the server's to tell; the choice itself shows at once.
                  level: item.level && patch.level !== undefined ? { ...item.level, from: patch.level } : item.level,
                  plan: patchedPlan(item.plan, patch),
                }
              : item,
          ) ?? null,
      });
      waiting++;
      return planQueue.add(async () => {
        try {
          const answer = await api.savePath(patch);
          // An answer to an earlier tap must not undo the one after it.
          if (waiting === 1) set({ languages: answer.languages });
        } catch {
          // Not `load`, which waits for this very save.
          await read();
          set({ failed: true });
        } finally {
          waiting--;
        }
      });
    },
    async beginner(lang) {
      set({ failed: false });
      try {
        await api.levelStep(lang, "new");
        return true;
      } catch {
        set({ failed: true });
        return false;
      }
    },
    async levelFound() {
      const { me } = learner.get();
      if (me) learner.change({ ...me, offersLevelTest: false });
      firstSteps.mark("levelTested");
      await load();
    },
  };
}
