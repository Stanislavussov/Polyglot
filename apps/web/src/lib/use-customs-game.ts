import {
  type CustomsChoice,
  type CustomsItem,
  type CustomsLevel,
  type CustomsResult,
  type CustomsSession,
  customsFinished,
  playCustoms,
} from "@polyglot/core/word-customs";
import { computed, ref, shallowRef } from "vue";
import { loadCustoms, saveCustoms } from "./customs-store";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";

/** The server takes at most this many. */
const MAX_SEEN = 200;

export interface CustomsAnswer {
  item: CustomsItem;
  choice: CustomsChoice;
  result: CustomsResult;
  /** Missed on its first try, so it will stand at the window once more. */
  returns: boolean;
}

const without = (list: readonly string[], id: string) => list.filter((known) => known !== id);
const append = (list: readonly string[], id: string) => [...without(list, id), id].slice(-MAX_SEEN);

/** One visit to "Word customs": the rules run here through the core engine, the server deals. */
export function useCustomsGame() {
  const saved = loadCustoms();
  const phase = ref<"loading" | "failed" | "unavailable" | "intro" | "playing" | "done">("loading");
  const game = shallowRef<CustomsSession | null>(null);
  const language = ref("");
  const audio = ref<AudioAccess>("off");
  const level = ref<CustomsLevel | "">(saved.level);
  /** The passport just checked: it stays until the learner has read the answer. */
  const answered = shallowRef<CustomsAnswer | null>(null);
  let { seen, again } = saved;
  /** The level of the dealt game: another choice before the start needs another deal. */
  let dealtLevel: CustomsLevel | "" = "";

  const remember = () => saveCustoms({ level: level.value, seen, again });

  const words = useGameWords(
    (id, _lang, entryId) => {
      if (!game.value) return;
      const items = game.value.items.map((item) => (item.id === id ? { ...item, entryId } : item));
      game.value = { ...game.value, items };
    },
    remember,
    (id) => learnApi.customsSaveWord(id),
  );

  const item = computed(() => answered.value?.item ?? game.value?.items[game.value.index] ?? null);
  /** Which passport of the queue is at the window, counted from one. */
  const place = computed(() => (game.value ? game.value.index + (answered.value ? 0 : 1) : 0));
  const played = computed(() =>
    (game.value?.results ?? []).flatMap((result, index) => {
      const word = game.value?.items[index];
      return word ? [{ item: word, result }] : [];
    }),
  );
  const unsaved = computed(() => played.value.filter((word) => word.item.entryId === null).map((word) => word.item));

  function answer(choice: CustomsChoice): void {
    const before = game.value;
    const current = item.value;
    if (!before || !current || answered.value) return;
    const { session, result } = playCustoms(before, choice);
    if (!result) return;
    const firstTry = before.index < before.dealt;
    game.value = session;
    answered.value = { item: current, choice, result, returns: firstTry && result === "missed" };
    haptic(result === "right" ? "success" : "error");
    seen = append(seen, current.id);
    // Only a first try tells: right after the answer was shown, the second one is no proof.
    if (firstTry) again = result === "missed" ? append(again, current.id) : without(again, current.id);
    remember();
  }

  function next(): void {
    if (!answered.value) return;
    answered.value = null;
    if (game.value && customsFinished(game.value)) phase.value = "done";
  }

  async function deal(then: "intro" | "playing"): Promise<void> {
    phase.value = "loading";
    answered.value = null;
    try {
      const dealt = await learnApi.customsGame({ seen, again, ...(level.value ? { level: level.value } : {}) });
      audio.value = dealt.audio;
      game.value = dealt.game?.session ?? null;
      language.value = dealt.game?.language ?? "";
      if (dealt.game) level.value = dealtLevel = dealt.game.level;
      phase.value = dealt.game ? then : "unavailable";
    } catch {
      phase.value = "failed";
    }
  }

  async function start(): Promise<void> {
    if (level.value !== dealtLevel) return deal("playing");
    phase.value = "playing";
  }

  function pickLevel(picked: CustomsLevel): void {
    level.value = picked;
    remember();
  }

  return {
    ...words,
    again: () => deal("playing"),
    answer,
    answered,
    audio,
    game,
    item,
    language,
    level,
    next,
    open: () => deal("intro"),
    phase,
    pickLevel,
    place,
    played,
    start,
    unsaved,
  };
}
