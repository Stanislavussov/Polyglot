import type { Meme, MemeAnswer, MemeWord } from "@polyglot/core/meme-talk";
import { type UsedUp, usedUp } from "../lib/api-error";
import { type MemeMeaning, type MemeMeanings, meaningOf } from "../lib/meme-meanings";
import { dealMemes } from "../lib/memes";
import type { GameBooks } from "./game-ports";
import { keep, readKept } from "./kept";
import type { LearnApi } from "./learn-api";
import type { DeviceStorage } from "./ports";
import type { Practice } from "./practice";
import { createSaves, type Saves } from "./saves";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

const SEEN_KEY = "polyglot.memes.seen";

/** Kept on this device only; the latest last. */
export function loadSeenMemes(storage: DeviceStorage): readonly string[] {
  const saved = readKept<unknown>(storage, SEEN_KEY);
  return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
}
export const markMemeSeen = (storage: DeviceStorage, id: string): void =>
  keep(storage, SEEN_KEY, [...loadSeenMemes(storage).filter((other) => other !== id), id]);

type MemeReview = Extract<MemeAnswer, { natural: string }>;

export interface MemeTalkState {
  round: readonly Meme[];
  index: number;
  text: string;
  /** What was sent: it stays beside its review. */
  told: string;
  answer: MemeAnswer | null;
  /** Asked for instead of describing. */
  meaning: MemeMeaning | null;
  /** The words of every review of this round. */
  words: readonly MemeWord[];
  busy: boolean;
  failed: boolean;
  dealFailed: boolean;
  limit: UsedUp | null;
}

export interface MemeTalk extends Store<MemeTalkState> {
  /** The words kept from the reviews. */
  saves: Pick<Saves, "get" | "subscribe">;
  /** The pictures speak English: a round is dealt only to whoever learns it. */
  isLearnt: () => boolean;
  /** Undefined before a round and after it. */
  meme: () => Meme | undefined;
  /** What came back, unless it was written in another language. */
  review: () => MemeReview | null;
  deal: () => Promise<void>;
  write: (text: string) => void;
  /** True: the answer is there. */
  tell: () => Promise<boolean>;
  explain: () => void;
  next: () => void;
  save: (word: string) => Promise<void>;
}

/** One visit to "English in memes": a few pictures, each described once and then answered with help, or just explained. */
export function createMemeTalk(ports: {
  gameBooks: Pick<GameBooks, "memeMeanings" | "memes">;
  learnApi: Pick<LearnApi, "describeMeme" | "saveMemeWord">;
  practice: Pick<Practice, "step">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}): MemeTalk {
  const { gameBooks, learnApi, practice, settings, storage } = ports;
  const NEW_MEME = { text: "", told: "", answer: null, meaning: null, busy: false, failed: false } as const;
  const { get, set, subscribe } = createStore<MemeTalkState>({
    ...NEW_MEME,
    round: [],
    index: 0,
    words: [],
    dealFailed: false,
    limit: null,
  });
  const saves = createSaves({}, { atOnce: true });
  // An answer about a meme already left must not land on the next one.
  let turn = 0;
  let meanings: MemeMeanings = {};

  const meme = () => get().round[get().index];
  function review(): MemeReview | null {
    const { answer } = get();
    return answer && "natural" in answer ? answer : null;
  }
  function show(index: number): void {
    turn += 1;
    set({ ...NEW_MEME, index });
  }

  return {
    get,
    subscribe,
    saves,
    isLearnt: () => settings.get().settings?.learningLangs.includes("en") ?? false,
    meme,
    review,
    async deal() {
      set({ dealFailed: false });
      try {
        const [memes, explained] = await Promise.all([
          gameBooks.memes(),
          gameBooks.memeMeanings(settings.get().settings?.interfaceLang ?? "en"),
        ]);
        meanings = explained;
        set({ round: dealMemes(memes, loadSeenMemes(storage), Math.random), words: [] });
        show(0);
        practice.step("memes", "started");
      } catch {
        set({ dealFailed: true });
      }
    },
    write: (text) => set({ text }),
    async tell() {
      const current = meme();
      const description = get().text.trim();
      if (!current || get().busy || review() || !description) return false;
      const asked = turn;
      set({ busy: true, failed: false, limit: null, answer: null });
      try {
        const answer = await learnApi.describeMeme(current.id, description);
        if (asked !== turn) return false;
        set({ answer, busy: false });
        if (!("natural" in answer)) return false;
        const { words } = get();
        const added = answer.words.filter(({ text }) => words.every((one) => one.text !== text));
        set({ told: description, text: "", words: [...words, ...added] });
        markMemeSeen(storage, current.id);
        return true;
      } catch (error) {
        if (asked === turn) {
          const limit = usedUp(error);
          set({ busy: false, limit, failed: !limit });
        }
        return false;
      }
    },
    explain() {
      const current = meme();
      if (!current || get().busy || review()) return;
      set({ meaning: meaningOf(current, meanings) });
      markMemeSeen(storage, current.id);
    },
    next() {
      show(get().index + 1);
      if (!meme()) practice.step("memes", "finished");
    },
    save: (word) =>
      saves.save(word, async () => {
        await learnApi.saveMemeWord(word);
        practice.step("memes", "saved");
      }),
  };
}
