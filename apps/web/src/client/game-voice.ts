import type { AudioAccess } from "../lib/types";
import type { Api } from "./api";
import type { GameSwitchesState } from "./game-switches";
import type { Speakers } from "./ports";
import type { Store } from "./store";

export interface SpokenWord {
  entryId: number | null;
  starterId?: string;
  lang: string;
}

export interface GameVoicePorts {
  api: Pick<Api, "audio" | "starterAudio">;
  /** The one all word games share, unless the place has a switch of its own. */
  gameSwitches: Store<Pick<GameSwitchesState, "voice">>;
  speakers: Speakers;
}

/** Says the words of a game. Silent when the learner turned it off or the plan has no pronunciation. */
export interface GameVoice {
  /** Call inside a tap: iOS plays sound later only from a player first started by a finger. */
  unlock: () => void;
  /** On its way while the word is played, so it is heard the moment the word is answered. */
  prepare: (word: SpokenWord) => void;
  /** Says the word now instead of whatever is being said. Never rejects: every game plays in full without sound. */
  say: (word: SpokenWord) => Promise<void>;
  /** For a word that is the question itself: `starts` is called with its first sound, and true means it was said to its end. */
  hear: (word: SpokenWord, starts: () => void) => Promise<boolean>;
  hush: () => void;
  /** The game is left. */
  close: () => void;
}

const keyOf = ({ entryId, starterId, lang }: SpokenWord) => `${entryId ?? starterId}:${lang}`;

/** `onSwitch`: the learner has just turned the sound of the games on or off. */
export function createGameVoice(
  ports: GameVoicePorts,
  access: () => AudioAccess,
  onSwitch: () => void = () => {},
): GameVoice {
  const { api, gameSwitches, speakers } = ports;
  const speaker = speakers.open();
  const sounds = new Map<string, Promise<Blob | null>>();
  let turn = 0;
  let whenOver = () => {};
  function newTurn(): number {
    whenOver();
    turn += 1;
    return turn;
  }

  const allowed = () => gameSwitches.get().voice && access() === "ok";

  function fetchWord({ entryId, starterId, lang }: SpokenWord): Promise<Blob> {
    if (entryId !== null) return api.audio(entryId, lang);
    if (starterId) return api.starterAudio(starterId, lang);
    return Promise.reject(new Error("A spoken word needs entryId or starterId"));
  }

  function load(word: SpokenWord): Promise<Blob | null> {
    const key = keyOf(word);
    const known = sounds.get(key);
    if (known) return known;
    const loading = fetchWord(word).catch(() => {
      sounds.delete(key);
      return null;
    });
    sounds.set(key, loading);
    return loading;
  }

  /** The turn of the word that now sounds; null when it does not. */
  async function start(word: SpokenWord): Promise<{ mine: number; over: Promise<void> } | null> {
    if (!allowed()) return null;
    const mine = newTurn();
    const sound = await load(word);
    // Another word was asked for, or the sound was turned off, while this one was on its way.
    if (!sound || turn !== mine || !allowed()) return null;
    let over = () => {};
    const ends = new Promise<void>((resolve) => {
      over = resolve;
    });
    const isHeard = await speaker.play(sound, over).then(
      () => true,
      () => false,
    );
    if (!isHeard || turn !== mine) return null;
    whenOver = over;
    return { mine, over: ends };
  }

  function unlock(): void {
    if (allowed()) speaker.unlock();
  }

  function hush(): void {
    newTurn();
    speaker.stop();
  }

  let wasOn = gameSwitches.get().voice;
  // At once, still inside the press: later iOS would not let the words after it sound.
  const leave = gameSwitches.subscribe(() => {
    const isOn = gameSwitches.get().voice;
    if (isOn === wasOn) return;
    wasOn = isOn;
    if (isOn) unlock();
    else hush();
    onSwitch();
  });

  return {
    unlock,
    prepare(word) {
      if (allowed()) void load(word);
    },
    say: async (word) => void (await start(word)),
    async hear(word, starts) {
      const said = await start(word);
      if (!said) return false;
      starts();
      await said.over;
      return turn === said.mine;
    },
    hush,
    close() {
      leave();
      hush();
    },
  };
}
