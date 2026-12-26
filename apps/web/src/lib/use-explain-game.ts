import type { ExplainAnswer, ExplainGame } from "@polyglot/core/word-explain";
import type { SnakeItem } from "@polyglot/core/word-snake";
import { computed, ref, shallowRef, watch } from "vue";
import { ApiError } from "./api";
import { useGameVoice } from "./game-voice";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import { practiceStep } from "./practice-log";
import { type HistoryWord, today } from "./snake-store";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";

const KEY = "polyglot.explain";
/** The server takes at most this many. */
const MAX_SEEN = 200;
/** Dictionary words kept from earlier days: fewer, or a word due again would wait too long. */
const MAX_SEEN_BEFORE = 50;

/** What closing the app mid-game must not lose. */
interface SavedExplain {
  day: string;
  game: ExplainGame;
  results: HistoryWord["result"][];
  /** The translation of the word on screen was looked at. */
  helped: boolean;
  /** A description typed, or sent and not judged yet. Missing in a game saved before 2026-12-26. */
  draft?: string;
  seen: number[];
  seenStarters: string[];
  language?: string;
  audio: AudioAccess;
  removed: number[];
}

function load(): SavedExplain | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as SavedExplain | null;
    return saved && Array.isArray(saved.game?.items) && Array.isArray(saved.results) ? saved : null;
  } catch {
    return null;
  }
}

const isGuessed = ({ result }: HistoryWord): boolean => result === "solved" || result === "helped";

/**
 * One visit to "Explain it to the monster". The server listens to each description and grades a guessed word itself. `planLang`: the language
 * of the plan it was opened from, until the learner picks another; their own choice stays as it was.
 */
export function useExplainGame(planLang?: string) {
  const ofPlan = ref(planLang);
  const phase = ref<"loading" | "failed" | "empty" | "ready">("loading");
  const game = shallowRef<ExplainGame | null>(null);
  /** One per finished word; the next word is the one after them. */
  const results = ref<HistoryWord["result"][]>([]);
  const audio = ref<AudioAccess>("off");
  const language = ref<string>();
  const text = ref("");
  const answer = shallowRef<ExplainAnswer | null>(null);
  /** The description sent last: the learner's line in the talk with the monster. */
  const told = ref("");
  const busy = ref(false);
  const failed = ref(false);
  const limit = shallowRef<{ resetAt?: string } | null>(null);
  /** A look at the translation makes a guessed word count as recalled with effort; a missed description is no grade. */
  const helped = ref(false);
  /** One description a word: it was checked and stays on screen, guessed or not, until the learner goes on. */
  const judged = ref(false);
  let seen: number[] = [];
  let seenStarters: string[] = [];
  /** An answer to a word already left must not land on the next one. */
  let round = 0;

  const words = useGameWords(
    "explain",
    (starterId, lang, entryId) => {
      if (game.value?.languageCode !== lang) return;
      const saved = (item: SnakeItem) => (item.starterId === starterId ? { ...item, entryId } : item);
      game.value = { ...game.value, items: game.value.items.map(saved) };
    },
    remember,
  );
  const { removed } = words;
  const voice = useGameVoice(() => audio.value);

  const index = computed(() => results.value.length - (judged.value ? 1 : 0));
  const item = computed(() => game.value?.items[index.value] ?? null);
  const finished = computed(() => phase.value === "ready" && item.value === null);
  const played = computed<HistoryWord[]>(() => {
    const { items = [], languageCode = "" } = game.value ?? {};
    const inOrder = items.flatMap((word, i) => {
      const result = results.value[i];
      return result ? [{ item: word, language: languageCode, result }] : [];
    });
    // The words worth another look stand on top of the list.
    return [...inOrder.filter((word) => !isGuessed(word)), ...inOrder.filter(isGuessed)];
  });
  const guessedCount = computed(() => played.value.filter(isGuessed).length);

  const spoken = (word: SnakeItem) => ({ ...word, lang: game.value?.languageCode ?? "" });
  // By the text, not the item: a word saved while it is on screen is a new object and was already asked for.
  watch(
    () => item.value?.answer,
    () => {
      if (item.value) voice.prepare(spoken(item.value));
    },
  );
  watch(text, remember);

  function remember(): void {
    if (!game.value) return;
    const saved: SavedExplain = {
      day: today(),
      game: game.value,
      results: results.value,
      helped: helped.value && !judged.value,
      draft: text.value || (busy.value && !judged.value ? told.value : ""),
      seen,
      seenStarters,
      language: language.value,
      audio: audio.value,
      removed: removed.value,
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // A full or blocked storage loses only the way back into this game.
    }
  }

  function clearRound(): void {
    round++;
    voice.stop();
    text.value = "";
    told.value = "";
    answer.value = null;
    busy.value = false;
    failed.value = false;
    helped.value = false;
    judged.value = false;
  }

  function markSeen({ entryId, starterId }: SnakeItem): void {
    if (entryId) seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
    if (starterId) seenStarters = [...seenStarters.filter((id) => id !== starterId), starterId].slice(-MAX_SEEN);
  }

  function finish(result: HistoryWord["result"]): void {
    if (item.value) markSeen(item.value);
    results.value = [...results.value, result];
    if (results.value.length === game.value?.items.length) practiceStep("explain", "finished");
    remember();
  }

  /** A text that was not checked returns to the box to be mended, unless something new is typed there already. */
  function giveBack(description: string): void {
    if (text.value.trim() === "") text.value = description;
  }

  async function tell(): Promise<void> {
    const word = item.value;
    const description = text.value.trim();
    if (!word || !game.value || busy.value || judged.value || !description) return;
    const asked = round;
    voice.unlock();
    busy.value = true;
    failed.value = false;
    limit.value = null;
    answer.value = null;
    told.value = description;
    text.value = "";
    remember();
    try {
      const said = await learnApi.explainWord({
        // A ready-made word saved mid-game keeps both ids: as a dictionary word it can be graded.
        word: word.entryId === null ? { starterId: word.starterId ?? "" } : { entryId: word.entryId },
        language: game.value.languageCode,
        description,
        helped: helped.value,
      });
      if (asked !== round) return;
      answer.value = said;
      if (!("definition" in said)) giveBack(description);
      if (said.status === "guessed" || said.status === "missed") {
        if (said.status === "guessed") haptic("success");
        finish(said.status === "missed" ? "missed" : helped.value ? "helped" : "solved");
        judged.value = true;
        // Once more: the help belonged to the word just finished, not to the one a reload brings up.
        remember();
        void voice.say(spoken(word));
      }
    } catch (error) {
      if (asked !== round) return;
      told.value = "";
      giveBack(description);
      if (error instanceof ApiError && error.code === "limit") limit.value = { resetAt: error.body.resetAt };
      // The word or its language is gone from the account: no description of it can work any more.
      else if (error instanceof ApiError && error.code === "not_found") await deal();
      else failed.value = true;
    } finally {
      if (asked === round) busy.value = false;
    }
  }

  function help(): void {
    helped.value = true;
    remember();
  }

  /** From a checked word to the next one. */
  function next(): void {
    clearRound();
  }

  function skip(): void {
    // The server grades a guess on its own: a word skipped in the meantime would be both skipped and recalled.
    if (!item.value || judged.value || busy.value) return;
    clearRound();
    finish("skipped");
  }

  async function deal(): Promise<void> {
    clearRound();
    const asked = round;
    phase.value = "loading";
    try {
      const dealt = await learnApi.explainGame({ seen, seenStarters, language: ofPlan.value ?? language.value });
      if (asked !== round) return;
      game.value = dealt.game;
      results.value = [];
      audio.value = dealt.audio;
      phase.value = dealt.game ? "ready" : "empty";
      if (dealt.game) practiceStep("explain", "started");
      remember();
    } catch {
      if (asked === round) phase.value = "failed";
    }
  }

  async function playIn(code: string): Promise<void> {
    language.value = code;
    ofPlan.value = undefined;
    await deal();
  }

  async function open(): Promise<void> {
    const saved = load();
    if (saved) {
      language.value = saved.language;
      removed.value = saved.removed;
      const sameDay = saved.day === today();
      // The server never hears of a skipped word, so what was shown is remembered here for longer than a day.
      seenStarters = saved.seenStarters;
      seen = sameDay ? saved.seen : saved.seen.slice(-MAX_SEEN_BEFORE);
      const left = saved.game.items[saved.results.length];
      // A game left at its first word was not begun: coming back to it would show that same word every time.
      const begun = saved.results.length > 0 || saved.helped || Boolean(saved.draft);
      if (sameDay && left && begun && (!ofPlan.value || saved.game.languageCode === ofPlan.value)) {
        game.value = saved.game;
        results.value = saved.results;
        helped.value = saved.helped;
        text.value = saved.draft ?? "";
        audio.value = saved.audio;
        phase.value = "ready";
        return;
      }
      if (left) markSeen(left);
    }
    await deal();
  }

  const saveWord = (word: SnakeItem, code: string) => words.saveWords([{ ...word, lang: code }]);

  return {
    ...words,
    answer,
    audio,
    busy,
    deal,
    failed,
    finished,
    game,
    guessedCount,
    help,
    index,
    item,
    judged,
    language: computed(() => ofPlan.value ?? language.value),
    limit,
    next,
    open,
    phase,
    playIn,
    played,
    saveWord,
    skip,
    tell,
    text,
    told,
    voice,
  };
}
