import { isApiError } from "../lib/api-error";
import type { Api } from "./api";
import type { Player } from "./ports";
import { createStore, type Store } from "./store";

/** What is said, by where its text is: the server speaks nothing it was not asked about before. */
export interface SpokenText {
  entryId?: number;
  /** A word of the picker, not in the dictionary yet. */
  pickItemId?: number;
  /** A translation not saved yet. */
  saveToken?: string;
  /** A ready-made word of the word games. */
  starterId?: string;
  dayWordId?: number;
  /** An expression from the feed. */
  expressionToken?: string;
  /** A sentence or a word of "Crack the code". */
  lockTextId?: string;
  lang: string;
}

type SoundApi = Pick<
  Api,
  "audio" | "expressionAudio" | "lockAudio" | "pickAudio" | "starterAudio" | "translateAudio" | "wordOfDayAudio"
>;

/** The name of a sound, and how to get it. */
function soundOf(api: SoundApi, text: SpokenText): [key: string, fetch: () => Promise<Blob>] {
  const { entryId, pickItemId, saveToken, starterId, dayWordId, expressionToken, lockTextId, lang } = text;
  if (lockTextId !== undefined) return [`lock:${lockTextId}`, () => api.lockAudio(lockTextId)];
  if (expressionToken !== undefined)
    return [`expression:${expressionToken}`, () => api.expressionAudio(expressionToken)];
  if (dayWordId !== undefined) return [`day:${dayWordId}:${lang}`, () => api.wordOfDayAudio(dayWordId, lang)];
  if (starterId !== undefined) return [`starter:${starterId}:${lang}`, () => api.starterAudio(starterId, lang)];
  if (pickItemId !== undefined) return [`pick:${pickItemId}`, () => api.pickAudio(pickItemId)];
  if (entryId !== undefined) return [`entry:${entryId}:${lang}`, () => api.audio(entryId, lang)];
  if (saveToken !== undefined) return [`token:${saveToken}:${lang}`, () => api.translateAudio(saveToken, lang)];
  throw new Error("Nothing names what is to be said");
}

export interface Pronunciation extends Store<{ loading: boolean }> {
  play: (text: SpokenText) => Promise<void>;
}

/** A button that says a word. `onFailed` is given a text key: the button itself has no room for it. */
export function createPronunciation(
  { api, player }: { api: SoundApi; player: Player },
  { onLocked, onFailed }: { onLocked: () => void; onFailed: (key: string) => void },
): Pronunciation {
  const { get, set, subscribe } = createStore({ loading: false });
  // Hearing a word again must not pay for its synthesis again.
  const sounds = new Map<string, Blob>();

  return {
    get,
    subscribe,
    async play(text) {
      if (get().loading) return;
      set({ loading: true });
      try {
        const [key, fetch] = soundOf(api, text);
        const sound = sounds.get(key) ?? (await fetch());
        sounds.set(key, sound);
        await player.play(sound);
      } catch (error) {
        const code = isApiError(error) ? error.code : undefined;
        // The plan ended while the card stood open.
        if (code === "locked") onLocked();
        else onFailed(code === "too_long" ? "web.audio.tooLong" : "web.audio.failed");
      } finally {
        set({ loading: false });
      }
    },
  };
}
