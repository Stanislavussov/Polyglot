import { ApiError, api } from "./api";
import { formatReset } from "./format";
import { lang, t } from "./i18n";
import { toastFailure } from "./toast";

export interface WordToSave {
  text: string;
  sourceLang: string;
}

interface Job {
  word: WordToSave;
  settle: (error: unknown) => void;
}

/** Each save makes a full card with the AI: a dozen at once would trip over the learner's own limit check. */
const PARALLEL = 3;
const RETRY_AFTER_MS = 3000;

// Outside any component: closing the sheet or opening another page must not lose a word already shown as saved.
const waiting: Job[] = [];
let running = 0;

const isLimit = (error: unknown): error is ApiError => error instanceof ApiError && error.code === "limit";

async function send({ text, sourceLang }: WordToSave): Promise<void> {
  try {
    await api.photoSave(text, sourceLang);
  } catch (error) {
    // The server's refusal is final. A phone put away mid-request only cuts the line, and saving twice is harmless.
    if (error instanceof ApiError) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    await api.photoSave(text, sourceLang);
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
  }
}

function fill(): void {
  while (running < PARALLEL && waiting.length > 0) void run(waiting.shift()!);
}

// A hidden page may never run again: what still waits its turn goes out now.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") for (const job of waiting.splice(0)) void run(job);
});

/** Saves words the screen already shows as saved. Each one that fails is given back, and all are named in one message. */
export function saveInBackground<T extends WordToSave>(
  words: readonly T[],
  onFailed: (word: T, error: unknown) => void,
): void {
  const failed: { word: T; error: unknown }[] = [];
  let left = words.length;
  for (const word of words) {
    const settle = (error: unknown) => {
      if (error) {
        failed.push({ word, error });
        onFailed(word, error);
      }
      if (--left === 0 && failed.length > 0) toastFailure(failureText(failed));
    };
    waiting.push({ word, settle });
  }
  fill();
}

function failureText(failed: readonly { word: WordToSave; error: unknown }[]): string {
  const message = t("web.photo.notSaved", { words: failed.map(({ word }) => word.text).join(", ") });
  const limit = failed.map(({ error }) => error).find(isLimit);
  return limit ? `${message}. ${t("web.limit.plan", { time: formatReset(limit.body.resetAt, lang.value) })}` : message;
}
