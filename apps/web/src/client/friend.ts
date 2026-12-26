import { isApiError } from "../lib/api-error";
import { longDate } from "../lib/format";
import { oneAtATime } from "../lib/one-at-a-time";
import type { DictionaryInvitation, Friend, FriendCard, HistoryWord, LearnerProfile } from "../lib/types";
import type { Api } from "./api";
import type { FriendNews } from "./friend-news";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const LATEST_WORDS = 3;

/** A text key; nothing when what is on the screen already may stay there. */
function problemOf(error: unknown, isShown: boolean): string | null {
  if (isApiError(error) && (error.status === 404 || error.status === 400)) return "web.friends.gone";
  return isShown ? null : "web.common.error";
}

export interface FriendState {
  friend: Friend | null;
  card: FriendCard | null;
  /** Newest first. */
  words: readonly HistoryWord[];
  /** Dictionaries this friend offers and the learner has not answered. */
  invitations: readonly DictionaryInvitation[];
  problem: string | null;
}

export interface FriendPage extends Store<FriendState> {
  load: () => Promise<void>;
  senderOf: (word: HistoryWord) => LearnerProfile | null;
  /** A dictionary for the two of them has been made. */
  created: () => Promise<void>;
  stop: () => void;
}

/** A friend up close: how they are doing, the dictionaries kept together, the latest words. */
export function createFriendPage(
  ports: {
    api: Pick<Api, "dictionaryInvitations" | "friendCard" | "friendWords">;
    learner: Pick<Learner, "get" | "load">;
    friendNews: Pick<FriendNews, "subscribe">;
    toasts: Pick<Toasts, "done">;
    language: Pick<Language, "t">;
  },
  friendId: number,
): FriendPage {
  const { api, learner, friendNews, toasts, language } = ports;
  const { get, set, subscribe } = createStore<FriendState>({
    friend: null,
    card: null,
    words: [],
    invitations: [],
    problem: null,
  });
  const load = oneAtATime(async () => {
    set({ problem: null });
    try {
      // The words are not marked as seen here: the learner has not opened them yet.
      const [card, { friend, words }, waiting] = await Promise.all([
        api.friendCard(friendId),
        api.friendWords(friendId),
        api.dictionaryInvitations().catch(() => ({ items: [] })),
        learner.load(),
      ]);
      // A nickname is unique, so it tells whose invitation it is.
      const invitations = waiting.items.filter(({ admin }) => admin.nickname === friend.nickname);
      set({ card, friend, words: words.slice(0, LATEST_WORDS), invitations });
    } catch (error) {
      set({ problem: problemOf(error, get().card !== null) });
    }
  });

  return {
    get,
    subscribe,
    load,
    senderOf: ({ mine }) => (mine ? (learner.get().me?.profile ?? null) : get().friend),
    async created() {
      toasts.done(language.t("web.shared.invited"));
      await load();
    },
    stop: friendNews.subscribe(() => void load()),
  };
}

export interface FriendWordsState {
  friend: Friend | null;
  /** Oldest first. */
  words: readonly HistoryWord[];
  more: boolean;
  /** New words under the part being read. */
  below: number;
  problem: string | null;
  loadingEarlier: boolean;
  savingId: number | null;
}

/** The part of the history the learner is looking at: the words come and go around it. */
export interface HistoryView {
  /** Whether the newest word is on the screen, or almost. */
  atEnd: () => boolean;
  toEnd: () => Promise<void>;
  /** False when the word is not on the page: older than what is loaded, or not in this history at all. */
  toWord: (id: number) => Promise<boolean>;
  /** Words come in above; the ones being read stay where they were. */
  addAbove: (add: () => void) => Promise<void>;
}

export interface FriendWords extends Store<FriendWordsState> {
  load: () => Promise<void>;
  retry: () => void;
  loadEarlier: () => Promise<void>;
  toLatest: () => Promise<void>;
  /** The learner has moved through the history. */
  moved: () => void;
  startsDay: (index: number) => boolean;
  dayOf: (word: HistoryWord) => string;
  react: (word: HistoryWord, reaction: string | null) => Promise<void>;
  save: (word: HistoryWord) => Promise<void>;
  stop: () => void;
}

/** Every word the two sent each other. `askedWord`: the one a Telegram message brought the learner to. */
export function createFriendWords(
  ports: {
    api: Pick<Api, "friendWords" | "reactToWord" | "saveFriendWord" | "seenWords">;
    learner: Pick<Learner, "change" | "get" | "load">;
    friendNews: Pick<FriendNews, "subscribe">;
    toasts: Pick<Toasts, "done">;
    language: Pick<Language, "code" | "t">;
  },
  { friendId, askedWord, view }: { friendId: number; askedWord: number; view: HistoryView },
): FriendWords {
  const { api, learner, friendNews, toasts, language } = ports;
  const { get, set, subscribe } = createStore<FriendWordsState>({
    friend: null,
    words: [],
    more: false,
    below: 0,
    problem: null,
    loadingEarlier: false,
    savingId: null,
  });
  const failed = () => toasts.done(language.t("web.common.error"));
  const update = (id: number, change: Partial<HistoryWord>) =>
    set({ words: get().words.map((word) => (word.id === id ? { ...word, ...change } : word)) });
  const dayOf = (word: HistoryWord) => longDate(word.createdAt, language.code());

  async function toLatest(): Promise<void> {
    set({ below: 0 });
    await view.toEnd();
  }
  const load = oneAtATime(async () => {
    try {
      const [history] = await Promise.all([api.friendWords(friendId), learner.load()]);
      const before = get();
      const newest = before.words.at(-1)?.id;
      const latest = [...history.words].reverse();
      const first = latest[0]?.id ?? 0;
      const opening = before.friend === null;
      const reading = !opening && !view.atEnd();
      // Coming back to the page brings the newest words again: what was loaded above them stays.
      // Unless more came in meanwhile than one answer holds: then the history starts anew, without a hole in it.
      const joined = before.words.some((word) => word.id >= first);
      const earlier = joined ? before.words.filter((word) => word.id < first) : [];
      const words = [...earlier, ...latest];
      set({
        words,
        friend: history.friend,
        problem: null,
        more: earlier.length === 0 ? history.more : before.more,
      });
      if (words.at(-1)?.id !== newest) {
        // Someone reading further up stays there; the button tells them.
        if (reading) {
          const added = words.filter((word) => !word.mine && word.id > (newest ?? 0)).length;
          set({ below: get().below + added });
        } else if (!(opening && (await view.toWord(askedWord)))) await toLatest();
      }
      const counts = await api.seenWords(friendId);
      const { me } = learner.get();
      if (me) learner.change({ ...me, ...counts });
    } catch (error) {
      const problem = problemOf(error, get().friend !== null);
      if (problem) set({ problem });
    }
  });

  return {
    get,
    subscribe,
    load,
    toLatest,
    dayOf,
    retry() {
      set({ problem: null });
      void load();
    },
    async loadEarlier() {
      set({ loadingEarlier: true });
      try {
        const history = await api.friendWords(friendId, get().words[0]?.id);
        await view.addAbove(() =>
          set({ words: [...[...history.words].reverse(), ...get().words], more: history.more }),
        );
      } catch {
        failed();
      } finally {
        set({ loadingEarlier: false });
      }
    },
    moved() {
      if (get().below && view.atEnd()) set({ below: 0 });
    },
    startsDay(index) {
      const [before, word] = [get().words[index - 1], get().words[index]];
      return !before || !word || dayOf(before) !== dayOf(word);
    },
    async react(word, reaction) {
      update(word.id, { reaction });
      try {
        await api.reactToWord(friendId, word.id, reaction);
      } catch {
        update(word.id, { reaction: word.reaction });
        failed();
      }
    },
    async save({ id }) {
      set({ savingId: id });
      try {
        await api.saveFriendWord(friendId, id);
        update(id, { saved: true });
      } catch {
        failed();
      } finally {
        set({ savingId: null });
      }
    },
    stop: friendNews.subscribe(() => void load()),
  };
}
