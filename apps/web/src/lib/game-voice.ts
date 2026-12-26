import { onScopeDispose, type Ref, watch } from "vue";
import { api } from "./api";
import type { AudioAccess } from "./types";
import { gameVoiceOn } from "./word-game-settings";

export interface SpokenWord {
  entryId: number | null;
  starterId?: string;
  lang: string;
}

export interface GameVoice {
  /** Call inside a tap: iOS plays sound later only from an element first started by a finger. */
  unlock(): void;
  /** On its way while the word is played, so it is heard the moment the word is answered. */
  prepare(word: SpokenWord): void;
  /** Says the word now instead of whatever is being said. Never rejects: every game plays in full without sound. */
  say(word: SpokenWord): Promise<void>;
  /** For a word that is the question itself: `starts` is called with its first sound, and true means it was said to its end. */
  hear(word: SpokenWord, starts: () => void): Promise<boolean>;
  stop(): void;
}

// The shortest valid WAV: playing it inside the tap unlocks the element for the words that follow.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

const keyOf = ({ entryId, starterId, lang }: SpokenWord) => `${entryId ?? starterId}:${lang}`;

function fetchWord({ entryId, starterId, lang }: SpokenWord): Promise<Blob> {
  if (entryId !== null) return api.audio(entryId, lang);
  if (starterId) return api.starterAudio(starterId, lang);
  return Promise.reject(new Error("A spoken word needs entryId or starterId"));
}

/** Says a word of a game. Silent when the learner turned it off or the plan has no pronunciation. */
export function createGameVoice(access: () => AudioAccess, on: Ref<boolean> = gameVoiceOn): GameVoice {
  const audio = new Audio();
  const urls = new Map<string, Promise<string | null>>();
  let turn = 0;
  let whenOver = () => {};
  // A pause too: a phone call or another player ends the word without an "ended".
  audio.onended = audio.onpause = () => whenOver();
  function newTurn(): number {
    whenOver();
    turn += 1;
    return turn;
  }

  const allowed = () => on.value && access() === "ok";
  const load = (word: SpokenWord): Promise<string | null> => {
    const key = keyOf(word);
    const known = urls.get(key);
    if (known) return known;
    const loading = fetchWord(word)
      .then((blob) => URL.createObjectURL(blob))
      .catch(() => {
        urls.delete(key);
        return null;
      });
    urls.set(key, loading);
    return loading;
  };

  /** The turn of the word that now sounds; null when it does not. */
  async function start(word: SpokenWord): Promise<number | null> {
    if (!allowed()) return null;
    const mine = newTurn();
    const url = await load(word);
    // Another word was asked for, or the sound was turned off, while this one was on its way.
    if (!url || turn !== mine || !allowed()) return null;
    audio.src = url;
    const sounds = await audio.play().then(
      () => true,
      () => false,
    );
    return sounds && turn === mine ? mine : null;
  }

  return {
    unlock() {
      if (!allowed()) return;
      audio.src = SILENCE;
      audio.play().catch(() => undefined);
    },
    prepare(word) {
      if (allowed()) void load(word);
    },
    say: async (word) => void (await start(word)),
    async hear(word, starts) {
      const mine = await start(word);
      if (mine === null) return false;
      starts();
      await new Promise<void>((over) => {
        whenOver = over;
        // A very short word can be over before anyone listens for its end.
        if (audio.paused) over();
      });
      return turn === mine;
    },
    stop() {
      newTurn();
      audio.pause();
    },
  };
}

/** `on`: the switch all word games share, unless the place has one of its own. */
export function useGameVoice(access: () => AudioAccess, on: Ref<boolean> = gameVoiceOn): GameVoice {
  const voice = createGameVoice(access, on);
  // At once, still inside the press: later iOS would not let the words after it sound.
  watch(on, (sounds) => (sounds ? voice.unlock() : voice.stop()), { flush: "sync" });
  onScopeDispose(() => voice.stop());
  return voice;
}
