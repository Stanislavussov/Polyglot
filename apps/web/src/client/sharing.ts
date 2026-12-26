import { inviteLink } from "../lib/invite-link";
import { sendFailure } from "../lib/send-failure";
import type { Friend, ShareableWord } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Pages } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export interface WordToShare {
  text: string;
  word: ShareableWord;
}

export interface SharingState {
  /** The word waiting for a friend to be chosen; the app shows one sheet for it, whatever page the word is on. */
  target: WordToShare | null;
  /** Kept after closing: the title must not empty while the sheet slides away. */
  text: string;
  /** Null until the server has answered. */
  friends: Friend[] | null;
  failed: boolean;
  busy: boolean;
  sent: ReadonlySet<number>;
  /** Nobody to pick yet, or someone new: a link brings the word and makes them friends. */
  byLink: boolean;
  link: string | null;
  message: string;
  /** A text key. */
  linkFailed: string | null;
}

export interface Sharing extends Store<SharingState> {
  share: (text: string, word: ShareableWord) => void;
  close: () => void;
  /** Made before a button is pressed: Safari opens the share sheet only straight from the tap, not after a request. */
  makeLink: () => Promise<void>;
  send: (friendId: number) => Promise<void>;
}

export function createSharing({
  api,
  language,
  toasts,
  pages,
}: {
  api: Pick<Api, "friends" | "wordLink" | "sendWord">;
  language: Pick<Language, "t">;
  toasts: Pick<Toasts, "done">;
  pages: Pick<Pages, "origin">;
}): Sharing {
  const { get, set, subscribe } = createStore<SharingState>({
    target: null,
    text: "",
    friends: null,
    failed: false,
    busy: false,
    sent: new Set(),
    byLink: false,
    link: null,
    message: "",
    linkFailed: null,
  });

  async function loadFriends(target: WordToShare): Promise<void> {
    try {
      const friends = (await api.friends()).items.filter((person) => person.state === "friend");
      // Closed, or opened for another word, while the answer was on its way.
      if (get().target !== target) return;
      set({ friends });
      if (friends.length === 0) await makeLink();
    } catch {
      if (get().target === target) set({ failed: true });
    }
  }

  async function makeLink(): Promise<void> {
    const { target } = get();
    if (!target) return;
    set({ byLink: true, link: null, linkFailed: null });
    try {
      const { token, word } = await api.wordLink(target.word);
      if (get().target !== target) return;
      // With its meaning, so the message is worth reading before the link is opened.
      const shown = word.meanings[0] ? `${word.original} – ${word.meanings[0].text}` : word.original;
      set({
        message: language.t("web.friends.wordMessage", { word: shown }),
        link: inviteLink(pages.origin(), token),
      });
    } catch (error) {
      if (get().target === target) set({ linkFailed: sendFailure(error) });
    }
  }

  return {
    get,
    subscribe,
    share(text, word) {
      const target = { text, word };
      set({ target, text, friends: null, failed: false, sent: new Set(), byLink: false });
      void loadFriends(target);
    },
    close: () => set({ target: null }),
    makeLink,
    async send(friendId) {
      const { target, busy, sent } = get();
      if (!target || busy || sent.has(friendId)) return;
      set({ busy: true });
      try {
        await api.sendWord(friendId, target.word);
        set({ sent: new Set([...get().sent, friendId]) });
      } catch (error) {
        toasts.done(language.t(sendFailure(error)));
      } finally {
        set({ busy: false });
      }
    },
  };
}
