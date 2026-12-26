import { type UsedUp, usedUp } from "../lib/api-error";
import type { Expression } from "../lib/learn-types";
import type { LearnApi } from "./learn-api";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

/** The server takes up to ten to steer away from; one alone let "more" bounce between two favourites. */
const AVOID_SIZE = 10;

export interface ExpressionsState {
  /** The last one stays while the next is on its way. */
  expression: Expression | null;
  busy: boolean;
  failed: boolean;
  limit: UsedUp | null;
}

export interface Expressions extends Store<ExpressionsState> {
  next: () => Promise<void>;
}

/** Expressions of the studied language, one at a time. */
export function createExpressions(ports: {
  learnApi: Pick<LearnApi, "expression">;
  practice: Pick<Practice, "step">;
}): Expressions {
  const { learnApi, practice } = ports;
  const { get, set, subscribe } = createStore<ExpressionsState>({
    expression: null,
    busy: false,
    failed: false,
    limit: null,
  });
  const shown: string[] = [];
  return {
    get,
    subscribe,
    async next() {
      if (get().busy) return;
      set({ busy: true, failed: false, limit: null });
      practice.step("expressions", "started");
      try {
        const { expression } = await learnApi.expression(shown.slice(-AVOID_SIZE));
        set({ expression });
        shown.push(expression.expression);
        practice.step("expressions", "finished");
      } catch (error) {
        const limit = usedUp(error);
        set({ limit, failed: !limit });
      } finally {
        set({ busy: false });
      }
    },
  };
}
