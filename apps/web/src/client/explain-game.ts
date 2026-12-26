import type { ExplainGame as Dealt, ExplainAnswer } from "@polyglot/core/word-explain";
import type { SnakeItem } from "@polyglot/core/word-snake";
import { isApiError } from "../lib/api-error";
import type { AudioAccess } from "../lib/types";
import { createGameVoice, type GameVoicePorts } from "./game-voice";
import { createGameWords, type GameWords, type GameWordsPorts } from "./game-words";
import { dayKey, keep, readKept } from "./kept";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import type { DeviceStorage, Haptics } from "./ports";
import { createSaves, type Saves } from "./saves";
import type { SettingsScreen } from "./settings";
import type { HistoryWord } from "./snake-store";
import { createStore, type Store } from "./store";

const KEY = "polyglot.explain";
/** The server takes at most this many. */
const MAX_SEEN = 200;
/** Dictionary words kept from earlier days: fewer, or a word due again would wait too long. */
const MAX_SEEN_BEFORE = 50;

type Result = HistoryWord["result"];

/** What closing the app mid-game must not lose. */
interface SavedExplain {
  day: string;
  game: Dealt;
  results: readonly Result[];
  /** The translation of the word on screen was looked at. */
  helped: boolean;
  /** A description typed, or sent and not judged yet. Missing in a game saved before 2026-12-26. */
  draft?: string;
  seen: number[];
  seenStarters: string[];
  language?: string;
  audio: AudioAccess;
  removed: readonly number[];
}

function load(storage: DeviceStorage): SavedExplain | null {
  const saved = readKept<SavedExplain>(storage, KEY);
  return saved && Array.isArray(saved.game?.items) && Array.isArray(saved.results) ? saved : null;
}

const isGuessed = ({ result }: HistoryWord): boolean => result === "solved" || result === "helped";

export interface ExplainState {
  phase: "loading" | "failed" | "empty" | "ready";
  game: Dealt | null;
  /** One per finished word; the next word is the one after them. */
  results: readonly Result[];
  audio: AudioAccess;
  /** The one the learner picked, in this visit or an earlier one. */
  language: string | undefined;
  text: string;
  answer: ExplainAnswer | null;
  /** The description sent last: the learner's line in the talk with the monster. */
  told: string;
  busy: boolean;
  failed: boolean;
  limit: { resetAt?: string } | null;
  /** A look at the translation makes a guessed word count as recalled with effort; a missed description is no grade. */
  helped: boolean;
  /** One description a word: it was checked and stays on screen, guessed or not, until the learner goes on. */
  judged: boolean;
}

interface ExplainPorts extends GameVoicePorts, GameWordsPorts {
  api: GameVoicePorts["api"] & GameWordsPorts["api"];
  learnApi: Pick<LearnApi, "explainGame" | "explainWord" | "saveSuggestedWord" | "snakeSaveStarter">;
  haptics: Haptics;
  language: Pick<Language, "t">;
  settings: Pick<SettingsScreen, "get" | "languageName">;
  storage: DeviceStorage;
}

export interface ExplainGame extends Store<ExplainState> {
  words: GameWords;
  /** The words the monster's answer suggests, by `keyOfSuggested`. */
  suggestions: Saves;
  keyOfSuggested: (word: string) => string;
  saveSuggested: (word: string) => void;
  open: () => Promise<void>;
  deal: () => Promise<void>;
  playIn: (language: string) => Promise<void>;
  type: (text: string) => void;
  tell: () => Promise<void>;
  /** The learner looks at the translation. */
  help: () => void;
  /** From a checked word to the next one. */
  next: () => void;
  skip: () => void;
  /** Inside the tap that sends a description, so that the word may be said when the answer comes. */
  unlockVoice: () => void;
  /** Something else is about to sound. */
  hush: () => void;
  index: () => number;
  item: () => SnakeItem | null;
  finished: () => boolean;
  /** The words worth another look first. */
  played: () => HistoryWord[];
  guessedCount: () => number;
  /** Those another game can deal. */
  missed: () => SnakeItem[];
  /** The answer with the words that help in it: a text that names the word or is in another language has none. */
  checked: () => Extract<ExplainAnswer, { definition: unknown }> | null;
  /** What the monster says. */
  speech: () => string;
  /** What an empty game was asked for. */
  emptyLanguage: () => string | undefined;
  stop: () => void;
}

const NEW_ROUND = {
  text: "",
  told: "",
  answer: null,
  busy: false,
  failed: false,
  helped: false,
  judged: false,
} satisfies Partial<ExplainState>;

/** One visit to "Explain it to the monster". The server listens to each description and grades a guessed word itself. */
export function createExplainGame(ports: ExplainPorts): ExplainGame {
  const { haptics, language, learnApi, practice, settings, storage } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<ExplainState>({
    ...NEW_ROUND,
    phase: "loading",
    game: null,
    results: [],
    audio: "off",
    language: undefined,
    limit: null,
  });
  let seen: number[] = [];
  let seenStarters: string[] = [];
  /** An answer to a word already left must not land on the next one. */
  let round = 0;
  const voice = createGameVoice(ports, () => get().audio);
  const suggestions = createSaves();
  const words = createGameWords(ports, {
    game: "explain",
    onSaved(starterId, lang, entryId) {
      const { game } = get();
      if (game?.languageCode !== lang) return;
      const saved = (item: SnakeItem) => (item.starterId === starterId ? { ...item, entryId } : item);
      set({ game: { ...game, items: game.items.map(saved) } });
    },
    remember,
  });

  const index = () => get().results.length - (get().judged ? 1 : 0);
  const item = () => get().game?.items[index()] ?? null;
  const spoken = (word: SnakeItem) => ({ ...word, lang: get().game?.languageCode ?? "" });
  /** Of the word now on screen, before it is asked for. */
  function prepareVoice(): void {
    const word = item();
    if (word) voice.prepare(spoken(word));
  }

  function played(): HistoryWord[] {
    const { game, results } = get();
    const inOrder = (game?.items ?? []).flatMap((word, i) => {
      const result = results[i];
      return result ? [{ item: word, language: game?.languageCode ?? "", result }] : [];
    });
    return [...inOrder.filter((word) => !isGuessed(word)), ...inOrder.filter(isGuessed)];
  }

  function remember(): void {
    const { audio, busy, game, helped, judged, language: picked, results, text, told } = get();
    if (!game) return;
    keep(storage, KEY, {
      day: dayKey(),
      game,
      results,
      helped: helped && !judged,
      draft: text || (busy && !judged ? told : ""),
      seen,
      seenStarters,
      language: picked,
      audio,
      removed: words.get().removed,
    } satisfies SavedExplain);
  }

  function clearRound(): void {
    round++;
    voice.hush();
    set(NEW_ROUND);
  }

  function markSeen({ entryId, starterId }: SnakeItem): void {
    if (entryId) seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
    if (starterId) seenStarters = [...seenStarters.filter((id) => id !== starterId), starterId].slice(-MAX_SEEN);
  }

  function finish(word: SnakeItem, result: Result, judged: boolean): void {
    markSeen(word);
    const results = [...get().results, result];
    set({ results, judged });
    if (results.length === get().game?.items.length) practice.step("explain", "finished");
    remember();
  }

  /** A text that was not checked returns to the box to be mended, unless something new is typed there already. */
  function giveBack(description: string): void {
    if (get().text.trim() === "") set({ text: description });
  }

  async function tell(): Promise<void> {
    const word = item();
    const { busy, game, helped, judged, text } = get();
    const description = text.trim();
    if (!word || !game || busy || judged || !description) return;
    const asked = round;
    voice.unlock();
    set({ busy: true, failed: false, limit: null, answer: null, told: description, text: "" });
    remember();
    try {
      const said = await learnApi.explainWord({
        // A ready-made word saved mid-game keeps both ids: as a dictionary word it can be graded.
        word: word.entryId === null ? { starterId: word.starterId ?? "" } : { entryId: word.entryId },
        language: game.languageCode,
        description,
        helped,
      });
      if (asked !== round) return;
      set({ answer: said });
      if (!("definition" in said)) giveBack(description);
      if (said.status === "guessed" || said.status === "missed") {
        if (said.status === "guessed") haptics.play("success");
        finish(word, said.status === "missed" ? "missed" : get().helped ? "helped" : "solved", true);
        void voice.say(spoken(word));
      }
    } catch (error) {
      if (asked !== round) return;
      set({ told: "" });
      giveBack(description);
      if (isApiError(error) && error.code === "limit") set({ limit: { resetAt: error.body.resetAt } });
      // The word or its language is gone from the account: no description of it can work any more.
      else if (isApiError(error) && error.code === "not_found") await deal();
      else set({ failed: true });
    } finally {
      if (asked === round) {
        set({ busy: false });
        remember();
      }
    }
  }

  async function deal(): Promise<void> {
    clearRound();
    const asked = round;
    set({ phase: "loading" });
    try {
      const { audio, game } = await learnApi.explainGame({ seen, seenStarters, language: get().language });
      if (asked !== round) return;
      set({ game, results: [], audio, phase: game ? "ready" : "empty" });
      if (game) practice.step("explain", "started");
      prepareVoice();
      remember();
    } catch {
      if (asked === round) set({ phase: "failed" });
    }
  }

  /** False: the kept game cannot be played on. */
  function resume(saved: SavedExplain): boolean {
    words.resume(saved.removed);
    set({ language: saved.language });
    const isSameDay = saved.day === dayKey();
    // The server never hears of a skipped word, so what was shown is remembered here for longer than a day.
    seenStarters = saved.seenStarters;
    seen = isSameDay ? saved.seen : saved.seen.slice(-MAX_SEEN_BEFORE);
    const left = saved.game.items[saved.results.length];
    if (!left) return false;
    // A game left at its first word was not begun: coming back to it would show that same word every time.
    const isBegun = saved.results.length > 0 || saved.helped || Boolean(saved.draft);
    if (!isSameDay || !isBegun) {
      markSeen(left);
      return false;
    }
    const { audio, draft = "", game, helped, results } = saved;
    set({ game, results, helped, text: draft, audio, phase: "ready" });
    prepareVoice();
    return true;
  }

  const languageCode = () => get().game?.languageCode ?? "";
  const keyOfSuggested = (word: string) => `${languageCode()}:${word.toLowerCase()}`;

  return {
    get,
    subscribe,
    words,
    suggestions,
    keyOfSuggested,
    saveSuggested(word) {
      const code = languageCode();
      if (!code) return;
      void suggestions.save(keyOfSuggested(word), async () => {
        await learnApi.saveSuggestedWord(word, code);
        practice.step("explain", "saved");
      });
    },
    async open() {
      const saved = load(storage);
      if (saved && resume(saved)) return;
      await deal();
    },
    deal,
    async playIn(picked) {
      set({ language: picked });
      await deal();
    },
    type(text) {
      set({ text });
      remember();
    },
    tell,
    help() {
      set({ helped: true });
      remember();
    },
    next() {
      clearRound();
      prepareVoice();
      remember();
    },
    skip() {
      const word = item();
      const { busy, judged } = get();
      // The server grades a guess on its own: a word skipped in the meantime would be both skipped and recalled.
      if (!word || judged || busy) return;
      clearRound();
      finish(word, "skipped", false);
      prepareVoice();
    },
    unlockVoice: voice.unlock,
    hush: voice.hush,
    index,
    item,
    finished: () => get().phase === "ready" && item() === null,
    played,
    guessedCount: () => played().filter(isGuessed).length,
    missed: () =>
      played().flatMap(({ item: word, result }) =>
        (result === "missed" || result === "skipped") && word.elsewhere && words.stateOf(word) !== "removed"
          ? [word]
          : [],
      ),
    checked() {
      const { answer } = get();
      return answer && "definition" in answer ? answer : null;
    },
    speech() {
      const { answer, busy } = get();
      if (busy) return t("web.explain.thinking");
      switch (answer?.status) {
        case "guessed":
          return t("web.explain.guessed", { word: answer.guesses[0] ?? item()?.answer ?? "" });
        case "missed":
          return answer.guesses.length > 0
            ? t("web.explain.missed", { guess: answer.guesses[0] ?? "" })
            : t("web.explain.noGuess");
        case "named":
          return t("web.explain.named", { word: answer.said });
        case "other_language":
          return t("web.explain.otherLanguage", { language: settings.languageName(languageCode()) });
        default:
          return t("web.explain.task");
      }
    },
    emptyLanguage: () => get().language ?? settings.get().settings?.learningLangs[0],
    stop: voice.close,
  };
}
