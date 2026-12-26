import { type ApiError, isApiError } from "../lib/api-error";
import { formatReset } from "../lib/format";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import type { DeviceStorage, Presence } from "./ports";
import type { Toasts } from "./toasts";

export interface WordToSave {
  text: string;
  sourceLang: string;
  /** Without one nobody has said yet that this is a word, or of which language: that is asked first. */
  translation: string;
}

type Found = Awaited<ReturnType<Api["photoLookup"]>>;

interface Job {
  word: WordToSave;
  settle: (error: unknown) => void;
}

/** Each save makes a full card with the AI: a dozen at once would trip over the learner's own limit check. */
const PARALLEL = 3;
const RETRY_AFTER_MS = 3000;

const isLimit = (error: unknown): error is ApiError => isApiError(error) && error.code === "limit";
const storeKey = (userId: number) => `polyglot.unsettled-saves.${userId}`;

/** Words of a photo, saved behind the learner's back: one for the whole app, as closing the sheet must lose nothing. */
export interface WordSaves {
  /** The quick translation of printed words, asked once: the screen and a save that came before the answer share it. */
  lookUp: (text: string, lang: string) => Promise<Found>;
  /** Saves words the screen already shows as saved. Each one that fails is given back, and named in a message. */
  save: <T extends WordToSave>(words: readonly T[], onFailed: (word: T, error: unknown) => void) => void;
  /** Takes up the saves the previous page did not hear the end of. */
  resume: (userId: number) => void;
}

export function createWordSaves(ports: {
  api: Pick<Api, "photoLookup" | "photoSave">;
  language: Pick<Language, "t" | "code">;
  learner: Pick<Learner, "get">;
  presence: Pick<Presence, "follow">;
  toasts: Pick<Toasts, "failure">;
  visit: DeviceStorage;
}): WordSaves {
  const { api, language, learner, presence, toasts, visit } = ports;
  const asked = new Map<string, Promise<Found>>();
  const waiting: Job[] = [];
  let running = 0;
  /** Refused words of every batch, told together once nothing is being saved: a second message would hide the first. */
  let refused: { word: WordToSave; error: unknown }[] = [];
  // Every page is loaded anew, and the answer to a save sent from the last one has nobody left to hear it.
  // Such saves are asked again on the next page: the server makes one card of a word, however often it is asked.
  const unsettled = new Set<WordToSave>();

  function lookUp(text: string, lang: string): Promise<Found> {
    const key = `${lang} ${text}`;
    const before = asked.get(key);
    if (before) return before;
    const answer = api.photoLookup(text, lang);
    asked.set(key, answer);
    // A failed one may be asked again.
    answer.catch(() => asked.delete(key));
    return answer;
  }

  function remember(): void {
    const { me } = learner.get();
    if (!me) return;
    const words = [...unsettled].map(({ text, sourceLang, translation }) => ({ text, sourceLang, translation }));
    visit.set(storeKey(me.id), words.length > 0 ? JSON.stringify(words) : null);
  }

  async function ask({ text, sourceLang, translation }: WordToSave): Promise<void> {
    await api.photoSave(text, translation ? sourceLang : (await lookUp(text, sourceLang)).sourceLang);
  }

  async function send(word: WordToSave): Promise<void> {
    try {
      await ask(word);
    } catch (error) {
      // The server's refusal is final. A phone put away mid-request only cuts the line, and the server makes one card of both.
      if (isApiError(error)) throw error;
      await new Promise<void>((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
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
        toasts.failure(failureText());
        refused = [];
      }
    }
  }

  function fill(): void {
    while (running < PARALLEL && waiting.length > 0) void run(waiting.shift()!);
  }

  // A hidden page may never run again: what still waits its turn goes out now.
  presence.follow((here) => {
    if (!here) for (const job of waiting.splice(0)) void run(job);
  });

  function save<T extends WordToSave>(words: readonly T[], onFailed: (word: T, error: unknown) => void): void {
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

  function failureText(): string {
    const message = language.t("web.photo.notSaved", { words: refused.map(({ word }) => word.text).join(", ") });
    const limit = refused.map(({ error }) => error).find(isLimit);
    if (!limit) return message;
    return `${message}. ${language.t("web.limit.plan", { time: formatReset(limit.body.resetAt, language.code()) })}`;
  }

  return {
    lookUp,
    save,
    resume(userId) {
      let words: WordToSave[] = [];
      try {
        words = JSON.parse(visit.get(storeKey(userId)) ?? "[]");
      } catch {
        return;
      }
      if (words.length > 0) save(words, () => undefined);
    },
  };
}
