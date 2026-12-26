import type { PaidFeatureId } from "@polyglot/core/paid-features";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import { type MentorLimit, mentorRefusal } from "./mentor-refusal";
import { forgetThread, loadThreads, type MentorThread, newThread, saveThread } from "./mentor-threads";
import type { DeviceStorage, Haptics, Ids } from "./ports";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

// The bot's mentor window; the server trims to it too, this keeps the request small.
const MAX_WINDOW = 20;

export interface MentorChatState {
  threads: MentorThread[];
  current: MentorThread;
  busy: boolean;
  limit: MentorLimit | null;
  errorText: string | null;
}

export interface MentorChat extends Store<MentorChatState> {
  /** True when the mentor answered, so the box can be cleared. */
  ask: (question: string) => Promise<boolean>;
  startNew: () => void;
  resume: (thread: MentorThread) => void;
  forget: (thread: MentorThread) => void;
}

/** The topics to come back to. */
export const earlierThreads = ({ threads, current }: MentorChatState): MentorThread[] =>
  threads.filter(({ id }) => id !== current.id);
/** Nothing asked in this topic yet. */
export const isUntouched = ({ busy, current }: MentorChatState): boolean => !busy && current.turns.length === 0;

/** `onLocked`: the plan has no mentor. */
export function createMentorChat(
  ports: {
    learnApi: Pick<LearnApi, "mentorChat">;
    haptics: Haptics;
    ids: Ids;
    language: Pick<Language, "t">;
    practice: Pick<Practice, "step">;
    storage: DeviceStorage;
  },
  onLocked: (feature: PaidFeatureId) => void,
): MentorChat {
  const { learnApi, haptics, ids, language, practice, storage } = ports;
  const QUIET = { limit: null, errorText: null };
  const { get, set, subscribe } = createStore<MentorChatState>({
    ...QUIET,
    threads: loadThreads(storage),
    current: newThread(ids.next(), ""),
    busy: false,
  });

  return {
    get,
    subscribe,
    startNew: () => set({ ...QUIET, current: newThread(ids.next(), "") }),
    resume: (current) => set({ ...QUIET, current }),
    forget: ({ id }) => set({ threads: forgetThread(storage, get().threads, id) }),
    async ask(question) {
      const text = question.trim();
      if (!text || get().busy) return false;
      set({ ...QUIET, busy: true });
      haptics.play("tap");
      const { current } = get();
      const first = current.turns.length === 0;
      const thread = first ? newThread(current.id, text) : current;
      if (first) practice.step("mentor", "started");
      try {
        const { answer } = await learnApi.mentorChat(text, thread.turns.slice(-MAX_WINDOW));
        const answered: MentorThread = {
          ...thread,
          turns: [...thread.turns, { role: "user", content: text }, { role: "assistant", content: answer }],
          updatedAt: Date.now(),
        };
        set({ current: answered, threads: saveThread(storage, get().threads, answered) });
        if (first) practice.step("mentor", "finished");
        haptics.play("success");
        return true;
      } catch (error) {
        haptics.play("error");
        const { locked, limit, text: errorText } = mentorRefusal(language.t, error, "web.learn.mentor.error");
        if (locked) onLocked(locked);
        set({ limit, errorText });
        return false;
      } finally {
        set({ busy: false });
      }
    },
  };
}
