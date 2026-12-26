import { isApiError } from "../lib/api-error";
import type { Companion, LearnerProfile } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const REFUSALS: Readonly<Record<number, string>> = { 409: "web.climb.full", 404: "web.friends.gone" };

/**
 * Friends on the same climb. `companions` is null until the server has answered; a failure leaves what was there, and the
 * plan does without. Every change resolves with false when the server said no; the reason has been said then.
 */
export interface ClimbTogether extends Store<{ companions: readonly Companion[] | null }> {
  load: () => Promise<void>;
  /** Going together waits for the answer: it brings the friend's place on the climb. */
  join: (friendId: number) => Promise<boolean>;
  decline: (friendId: number) => Promise<boolean>;
  alone: (friendId: number) => Promise<boolean>;
  ask: (friend: LearnerProfile & { id: number }) => Promise<boolean>;
}

export function createClimbTogether(ports: {
  api: Pick<Api, "answerClimb" | "climbAlone" | "climbTogether">;
  language: Pick<Language, "t">;
  learner: Pick<Learner, "change" | "get">;
  toasts: Pick<Toasts, "done">;
}): ClimbTogether {
  const { api, language, learner, toasts } = ports;
  const { get, set, subscribe } = createStore<ReturnType<ClimbTogether["get"]>>({ companions: null });

  function show(companions: readonly Companion[]): void {
    set({ companions });
    const { me } = learner.get();
    if (me) learner.change({ ...me, climbAsks: companions.filter(({ state }) => state === "asks").length });
  }

  async function load(): Promise<void> {
    const fresh = await api.climbTogether().catch(() => null);
    if (fresh) show(fresh.companions);
  }

  // Two answers in a row: the first reply does not know of the second change yet, and must not undo it on the screen.
  let latest = 0;

  /** Shows `guess` at once, and takes it back when the server says no. */
  async function change(
    guess: readonly Companion[] | null,
    request: Promise<{ companions: Companion[] }>,
  ): Promise<boolean> {
    const turn = ++latest;
    if (guess) show(guess);
    try {
      const answer = await request;
      if (turn === latest) show(answer.companions);
      return true;
    } catch (error) {
      toasts.done(language.t((isApiError(error) && REFUSALS[error.status]) || "web.common.error"));
      await load();
      return false;
    }
  }

  const without = (friendId: number) => get().companions?.filter(({ id }) => id !== friendId) ?? null;

  return {
    get,
    subscribe,
    load,
    join: (friendId) => change(null, api.answerClimb(friendId, true)),
    decline: (friendId) => change(without(friendId), api.answerClimb(friendId, false)),
    alone: (friendId) => change(without(friendId), api.climbAlone(friendId)),
    ask({ id, nickname, monster }) {
      const asked: Companion = { id, nickname, monster, state: "asked", climb: null };
      return change([...(without(id) ?? []), asked], api.answerClimb(id, true));
    },
  };
}
