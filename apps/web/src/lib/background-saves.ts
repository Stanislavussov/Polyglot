import { ApiError, api } from "./api";
import { formatReset } from "./format";
import { lang, t } from "./i18n";
import { me } from "./me-store";
import { lookUp } from "./photo-lookup";
import { toastFailure } from "./toast";

export interface WordToSave {
  text: string;
  sourceLang: string;
  /** Without one nobody has said yet that this is a word, or of which language: that is asked first. */
  translation: string;
  /** The sentence it was met in: the card is then made of that meaning. */
  context?: string;
}

interface Job {
  word: WordToSave;
  settle: (error: unknown) => void;
}

/** Each save makes a full card with the AI: a dozen at once would trip over the learner's own limit check. */
const PARALLEL = 3;
const RETRY_AFTER_MS = 3000;

// Outside any component: closing the sheet must not lose a word already shown as saved.
const waiting: Job[] = [];
let running = 0;
/** Refused words of every batch, told together once nothing is being saved: a second message would hide the first. */
let refused: { word: WordToSave; error: unknown }[] = [];

// Every page is loaded anew, and the answer to a save sent from the last one has nobody left to hear it.
// Such saves are asked again on the next page: the server makes one card of a word, however often it is asked.
const unsettled = new Set<WordToSave>();
const storeKey = (userId: number) => `polyglot.unsettled-saves.${userId}`;

function remember(): void {
  if (!me.value) return;
  const words = [...unsettled].map(({ text, sourceLang, translation, context }) => ({
    text,
    sourceLang,
    translation,
    context,
  }));
  try {
    if (words.length > 0) sessionStorage.setItem(storeKey(me.value.id), JSON.stringify(words));
    else sessionStorage.removeItem(storeKey(me.value.id));
  } catch {
    // Storage is off or full: the saves themselves still go on.
  }
}

/** Takes up the saves the previous page did not hear the end of. */
export function resumeSaves(userId: number): void {
  let words: WordToSave[] = [];
  try {
    words = JSON.parse(sessionStorage.getItem(storeKey(userId)) ?? "[]");
  } catch {
    return;
  }
  if (words.length > 0) saveInBackground(words, () => {});
}

const isLimit = (error: unknown): error is ApiError => error instanceof ApiError && error.code === "limit";

async function ask(word: WordToSave): Promise<void> {
  const { text, context } = word;
  const sourceLang = word.translation ? word.sourceLang : (await lookUp(text, word.sourceLang, context)).sourceLang;
  await api.photoSave(text, sourceLang, context);
}

async function send(word: WordToSave): Promise<void> {
  try {
    await ask(word);
  } catch (error) {
    // The server's refusal is final. A phone put away mid-request only cuts the line, and the server makes one card of both.
    if (error instanceof ApiError) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    await ask(word);
  }
}

async function run({ word, settle }: Job): Promise<void> {
  running++;
  try {
    await send(word);
    settle(null);
  } catch (error) {
    settle(error);
    // The rest would be refused the same way.
    if (isLimit(error)) for (const job of waiting.splice(0)) job.settle(error);
  } finally {
    running--;
    fill();
    if (running === 0 && refused.length > 0) {
      toastFailure(failureText(refused));
      refused = [];
    }
  }
}

function fill(): void {
  while (running < PARALLEL && waiting.length > 0) void run(waiting.shift()!);
}

// A hidden page may never run again: what still waits its turn goes out now.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") for (const job of waiting.splice(0)) void run(job);
});

/** Saves words the screen already shows as saved. Each one that fails is given back, and named in a message. */
export function saveInBackground<T extends WordToSave>(
  words: readonly T[],
  onFailed: (word: T, error: unknown) => void,
): void {
  for (const word of words) {
    unsettled.add(word);
    const settle = (error: unknown) => {
      unsettled.delete(word);
      remember();
      if (!error) return;
      refused.push({ word, error });
      onFailed(word, error);
    };
    waiting.push({ word, settle });
  }
  remember();
  fill();
}

function failureText(failed: readonly { word: WordToSave; error: unknown }[]): string {
  const message = t("web.photo.notSaved", { words: failed.map(({ word }) => word.text).join(", ") });
  const limit = failed.map(({ error }) => error).find(isLimit);
  return limit ? `${message}. ${t("web.limit.plan", { time: formatReset(limit.body.resetAt, lang.value) })}` : message;
}
