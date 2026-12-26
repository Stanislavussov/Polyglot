import { isApiError } from "../lib/api-error";
import type { GrammarResult } from "../lib/learn-types";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

export const MAX_GRAMMAR_TEXT = 1000;

export interface GrammarState {
  busy: boolean;
  result: GrammarResult | null;
  limit: { reason?: "plan" | "daily_ceiling"; resetAt?: string } | null;
  errorText: string | null;
}

export interface GrammarCheck extends Store<GrammarState> {
  check: (text: string) => Promise<void>;
}

export function createGrammarCheck(ports: {
  learnApi: Pick<LearnApi, "grammarCheck">;
  language: Pick<Language, "t">;
  practice: Pick<Practice, "step">;
}): GrammarCheck {
  const { learnApi, language, practice } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<GrammarState>({
    busy: false,
    result: null,
    limit: null,
    errorText: null,
  });

  function refusal(error: unknown): Partial<GrammarState> {
    const { code, body } = isApiError(error) ? error : { code: undefined, body: {} };
    if (code === "limit") return { limit: { reason: body.reason as "plan" | "daily_ceiling", resetAt: body.resetAt } };
    if (code === "too_long") return { errorText: t("web.learn.grammar.tooLong", { max: MAX_GRAMMAR_TEXT }) };
    if (code !== "grammar_limit") return { errorText: t("web.learn.grammar.error") };
    const limit = body.limit ?? 0;
    return { errorText: limit > 0 ? t("web.learn.grammar.limit", { limit }) : t("web.learn.grammar.notInPlan") };
  }

  return {
    get,
    subscribe,
    async check(typed) {
      const text = typed.trim();
      if (get().busy || text === "") return;
      set({ busy: true, limit: null, errorText: null });
      practice.step("grammar", "started");
      try {
        const result = await learnApi.grammarCheck(text);
        set({ result });
        if (result.status === "checked") practice.step("grammar", "finished");
      } catch (error) {
        set({ result: null, ...refusal(error) });
      } finally {
        set({ busy: false });
      }
    },
  };
}
