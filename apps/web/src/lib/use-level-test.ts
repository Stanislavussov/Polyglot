import { computed, ref } from "vue";
import type { LevelQuestion, LevelStep } from "./types";

const begun = new Map<string, ReturnType<typeof useLevelTest>>();

/** A test left half-way, by a swipe that closed its sheet too, goes on from the same question until the page is loaded anew. */
export function levelTestOf(lang: string, send: Parameters<typeof useLevelTest>[0]): ReturnType<typeof useLevelTest> {
  const test = begun.get(lang);
  if (test && !test.outcome.value) return test;
  const fresh = useLevelTest(send);
  begun.set(lang, fresh);
  return fresh;
}

/** Questions of one level; the server says which level comes next once all of them are answered. */
const BLOCK = 6;
/** The most a learner can be asked: four levels. */
const LONGEST = 24;
export const SKIP = "x";

/**
 * The level test on the page. The answers are the whole state (see `playPlacement` in core): the questions of a level
 * come at once, so only every sixth answer waits for the network.
 */
export function useLevelTest(send: (answers: string) => Promise<LevelStep>) {
  const questions = ref<LevelQuestion[]>([]);
  const answers = ref("");
  const busy = ref(false);
  const failed = ref(false);
  const outcome = ref<Exclude<LevelStep, { status: "ask" }> | null>(null);

  const question = computed(() => questions.value[answers.value.length] ?? null);
  const progress = computed(() => (outcome.value ? 1 : answers.value.length / LONGEST));
  const canGoBack = computed(() => answers.value.length > 0 && !busy.value && !outcome.value);

  /** Also the retry: the answers are still here. */
  async function load(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    failed.value = false;
    try {
      const step = await send(answers.value);
      if (step.status === "ask")
        questions.value = [...questions.value.slice(0, answers.value.length), ...step.questions];
      else outcome.value = step;
    } catch {
      failed.value = true;
    } finally {
      busy.value = false;
    }
  }

  async function choose(answer: number | typeof SKIP): Promise<void> {
    if (busy.value || !question.value) return;
    answers.value += answer;
    if (!question.value) await load();
  }

  function back(): void {
    if (!canGoBack.value) return;
    failed.value = false;
    answers.value = answers.value.slice(0, -1);
    // Another answer here may lead to another level: what was loaded after this one is asked for again.
    questions.value = questions.value.slice(0, (Math.floor(answers.value.length / BLOCK) + 1) * BLOCK);
  }

  return { question, answers, busy, failed, outcome, progress, canGoBack, load, choose, back };
}
