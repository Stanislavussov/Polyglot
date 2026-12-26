import { computed, ref, shallowRef } from "vue";
import { ApiError } from "./api";
import { saveInBackground } from "./background-saves";
import { lookUp } from "./photo-lookup";

export interface WordAsked {
  text: string;
  lang: string;
  /** The sentence it stands in. */
  context?: string;
}

type Trouble = "tooLong" | "unknown" | "failed";

/** Kept outside: a word saved on one page of the lesson is shown as saved when it is met again. */
const kept = ref(new Set<string>());
const keyOf = (text: string, lang: string) => `${lang} ${text}`;

/** One word at a time: what it means, and its place in the dictionary. */
export function useWordHelp() {
  const word = shallowRef<WordAsked | null>(null);
  const found = shallowRef<Awaited<ReturnType<typeof lookUp>> | null>(null);
  const trouble = ref<Trouble | null>(null);
  const limit = shallowRef<{ resetAt?: string } | null>(null);
  const saved = computed(() => found.value !== null && kept.value.has(keyOf(found.value.text, found.value.sourceLang)));

  async function ask(asked: WordAsked): Promise<void> {
    word.value = asked;
    found.value = null;
    trouble.value = null;
    limit.value = null;
    try {
      const answer = await lookUp(asked.text, asked.lang, asked.context);
      if (word.value !== asked) return;
      if (answer.saved) kept.value.add(keyOf(answer.text, answer.sourceLang));
      found.value = answer;
    } catch (error) {
      if (word.value !== asked) return;
      if (!(error instanceof ApiError)) trouble.value = "failed";
      else if (error.code === "limit") limit.value = { resetAt: error.body.resetAt };
      else if (error.code === "rejected") trouble.value = "tooLong";
      else trouble.value = error.code === "unknown_word" ? "unknown" : "failed";
    }
  }

  function save(): void {
    if (!word.value || !found.value || saved.value) return;
    const { text, sourceLang, translation } = found.value;
    const { context } = word.value;
    const key = keyOf(text, sourceLang);
    kept.value.add(key);
    // A refused one is named in a message: the card may be long closed.
    saveInBackground([{ text, sourceLang, translation, ...(context ? { context } : {}) }], () =>
      kept.value.delete(key),
    );
  }

  const close = (): void => {
    word.value = null;
  };

  return { ask, close, found, limit, save, saved, trouble, word };
}
