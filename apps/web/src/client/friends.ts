import { inviteLink } from "../lib/invite-link";
import { oneAtATime } from "../lib/one-at-a-time";
import type { AskFriendOutcome, DictionaryInvitation, Friend, FriendInList, FriendInviteAnswer } from "../lib/types";
import type { Access } from "./access";
import type { Api } from "./api";
import type { ClimbTogether } from "./climb-together";
import type { FriendNews } from "./friend-news";
import type { Language } from "./language";
import type { Learner } from "./learner";
import type { Pages } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const REPLIES: Record<AskFriendOutcome, { key: string; bad: boolean }> = {
  asked: { key: "web.friends.asked", bad: false },
  friends: { key: "web.friends.nowFriends", bad: false },
  already: { key: "web.friends.already", bad: false },
  unknown: { key: "web.friends.unknown", bad: true },
  self: { key: "web.friends.self", bad: true },
  too_many: { key: "web.friends.tooMany", bad: true },
};

export interface FriendsState {
  people: readonly FriendInList[] | null;
  invitations: readonly DictionaryInvitation[];
  failed: boolean;
  nickname: string;
  /** What came of asking by nickname. */
  answer: { text: string; bad: boolean } | null;
  busy: boolean;
  switching: boolean;
}

export const inState = ({ people }: FriendsState, state: Friend["state"]): FriendInList[] =>
  (people ?? []).filter((person) => person.state === state);
export const hasNews = ({ newWords, newReactions }: FriendInList): boolean => newWords + newReactions > 0;

export interface Friends extends Store<FriendsState> {
  load: () => Promise<void>;
  write: (nickname: string) => void;
  /** False: the nickname is to be written again. */
  ask: () => Promise<boolean>;
  /** True when they are friends now. */
  accept: (person: Friend) => Promise<boolean>;
  decline: (person: Friend) => Promise<boolean>;
  /** A friend, or a request the learner sent. */
  remove: (person: Friend) => Promise<boolean>;
  /** Whether friends see how the learner is doing. */
  showProgress: (shown: boolean) => Promise<void>;
  /** A friend waits for an answer about climbing together. */
  climbing: () => boolean;
  noteOf: (person: FriendInList) => string;
  stop: () => void;
}

export function createFriends(ports: {
  access: Pick<Access, "of">;
  api: Pick<Api, "answerFriend" | "askFriend" | "dictionaryInvitations" | "friends" | "removeFriend" | "showProgress">;
  climbTogether: Pick<ClimbTogether, "get" | "load">;
  learner: Pick<Learner, "change" | "get">;
  friendNews: Pick<FriendNews, "subscribe">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): Friends {
  const { access, api, climbTogether, learner, friendNews, toasts, language } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<FriendsState>({
    people: null,
    invitations: [],
    failed: false,
    nickname: "",
    answer: null,
    busy: false,
    switching: false,
  });

  function show(people: readonly FriendInList[]): void {
    set({ people });
    const { me } = learner.get();
    if (me) learner.change({ ...me, friendRequests: inState(get(), "incoming").length });
  }
  const load = oneAtATime(async () => {
    set({ failed: false });
    try {
      // Together, so nothing moves down when the second answer comes; without the invitations the page still works.
      const [friends, waiting] = await Promise.all([
        api.friends(),
        api.dictionaryInvitations().catch(() => ({ items: [] })),
        access.of("path") === "ok" && climbTogether.load(),
      ]);
      set({ invitations: waiting.items });
      show(friends.items);
    } catch {
      // A list already shown stays when a refresh fails.
      set({ failed: get().people === null });
    }
  });
  async function change(request: Promise<{ items: FriendInList[] }>): Promise<boolean> {
    set({ busy: true });
    try {
      show((await request).items);
      return true;
    } catch {
      toasts.done(t("web.common.error"));
      return false;
    } finally {
      set({ busy: false });
    }
  }

  return {
    get,
    subscribe,
    load,
    write: (nickname) => set({ nickname, answer: null }),
    async ask() {
      const name = get().nickname.trim();
      set({ busy: true });
      try {
        const { outcome, items } = await api.askFriend(name);
        show(items);
        const { key, bad } = REPLIES[outcome];
        set({ answer: { text: t(key, { name }), bad }, ...(bad ? {} : { nickname: "" }) });
        return !bad;
      } catch {
        set({ answer: { text: t("web.common.error"), bad: true } });
        return false;
      } finally {
        set({ busy: false });
      }
    },
    async accept({ id, nickname }) {
      const accepted = await change(api.answerFriend(id, true));
      if (accepted) toasts.done(t("web.friends.nowFriends", { name: nickname }));
      return accepted;
    },
    decline: ({ id }) => change(api.answerFriend(id, false)),
    remove: ({ id }) => change(api.removeFriend(id)),
    async showProgress(shown) {
      const { me } = learner.get();
      if (!me) return;
      const mark = (showsProgress: boolean) => learner.change({ ...(learner.get().me ?? me), showsProgress });
      // The switch has moved under the finger already; the state follows it, or takes it back.
      mark(shown);
      set({ switching: true });
      try {
        await api.showProgress(shown);
      } catch {
        mark(me.showsProgress);
        toasts.done(t("web.common.error"));
      } finally {
        set({ switching: false });
      }
    },
    climbing: () => (climbTogether.get().companions ?? []).some(({ state }) => state === "asks"),
    noteOf({ newWords, newReactions }) {
      if (newWords) return t("web.friends.newWords", { n: newWords });
      return newReactions ? t("web.friends.newReactions", { n: newReactions }) : t("web.friends.profile");
    },
    stop: friendNews.subscribe(() => void load()),
  };
}

export interface FriendInviteState {
  answer: FriendInviteAnswer | null;
  busy: boolean;
  failed: boolean;
}

/** A word or a climb waits even for someone who is a friend already. */
export const isOffered = ({ answer }: FriendInviteState): boolean =>
  answer?.status === "open" ||
  (answer?.status === "friends" && (answer.word !== null || (answer.climb && answer.climbs === undefined)));

export interface FriendInvite extends Store<FriendInviteState> {
  open: () => Promise<void>;
  /** True when they are friends now and the learner stays here. */
  accept: () => Promise<boolean>;
  title: () => string;
}

/** What a friend's link opens: who invites, and the word it brings. */
export function createFriendInvite(
  ports: {
    api: Pick<Api, "acceptFriendInvite" | "openFriendInvite">;
    pages: Pick<Pages, "replace">;
    language: Pick<Language, "t">;
  },
  token: string,
): FriendInvite {
  const { api, pages, language } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<FriendInviteState>({ answer: null, busy: true, failed: false });

  return {
    get,
    subscribe,
    async open() {
      set({ busy: true, failed: false });
      try {
        set({ answer: await api.openFriendInvite(token), busy: false });
      } catch {
        set({ failed: true, busy: false });
      }
    },
    async accept() {
      set({ busy: true, failed: false });
      try {
        const answer = await api.acceptFriendInvite(token);
        if (answer.status === "friends" && answer.word) {
          // The word is in the history with this friend, where it can be saved and answered. Back does not return to the link.
          pages.replace(`/friends/words/?with=${answer.friendId}`);
          return false;
        }
        if (answer.status === "friends" && answer.climbs) {
          pages.replace("/path/");
          return false;
        }
        set({ answer, busy: false });
        return true;
      } catch {
        set({ failed: true, busy: false });
        return false;
      }
    },
    title() {
      const { answer } = get();
      if (!answer || answer.status === "expired") return "";
      if (answer.status === "own") return t("web.friends.ownLink");
      const name = answer.inviter.nickname;
      if (answer.word) return t("web.friends.wordFrom", { name });
      if (answer.status === "friends" && answer.climbs === false) return t("web.climb.full");
      if (answer.climb) return t("web.climb.from", { name });
      return t(answer.status === "friends" ? "web.friends.nowFriends" : "web.friends.from", { name });
    },
  };
}

export interface OwnInvite extends Store<{ link: string | null; failed: string | null }> {
  /** Asked each time: removing a friend closes the old link, and taking it again makes it live longer. */
  make: () => Promise<void>;
}

/** The learner's own link that makes friends of whoever opens it. */
export function createOwnInvite({
  api,
  pages,
}: {
  api: Pick<Api, "friendInvite">;
  pages: Pick<Pages, "origin">;
}): OwnInvite {
  const { get, set, subscribe } = createStore<{ link: string | null; failed: string | null }>({
    link: null,
    failed: null,
  });
  return {
    get,
    subscribe,
    async make() {
      set({ link: null, failed: null });
      try {
        set({ link: inviteLink(pages.origin(), (await api.friendInvite()).token) });
      } catch {
        set({ failed: "web.common.error" });
      }
    },
  };
}
