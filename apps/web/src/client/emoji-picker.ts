import { EMOJI_GROUPS, type EmojiGroup, type EmojiWords, emojiName, STUDY_GROUP, searchEmoji } from "../lib/emoji-set";
import type { Language } from "./language";
import type { Texts } from "./ports";
import { createStore, type Store } from "./store";

export interface EmojiPickerState {
  query: string;
  /** The learner's language first, then English: it names the emoji, and both find it. */
  words: readonly EmojiWords[];
  ready: boolean;
}

export interface EmojiPicker extends Store<EmojiPickerState> {
  /** All of them, for the way from group to group. */
  groups: readonly EmojiGroup[];
  load: () => Promise<void>;
  search: (query: string) => void;
  found: () => readonly EmojiGroup[];
  groupName: (key: string) => string;
  nameOf: (emoji: string) => string;
}

/** `study`: the picks that suit a list of words come first. */
export function createEmojiPicker(
  { texts, language }: { texts: Pick<Texts, "emojiWords">; language: Pick<Language, "code" | "t"> },
  { study = false }: { study?: boolean } = {},
): EmojiPicker {
  const { get, set, subscribe } = createStore<EmojiPickerState>({ query: "", words: [], ready: false });
  const groups = study ? [STUDY_GROUP, ...EMOJI_GROUPS] : EMOJI_GROUPS;
  const groupName = (key: string) => language.t(`web.dictionaries.iconGroup.${key}`);
  return {
    get,
    subscribe,
    groups,
    groupName,
    async load() {
      const loaded = await Promise.allSettled([...new Set([language.code(), "en"])].map(texts.emojiWords));
      set({
        words: loaded.flatMap((file) => (file.status === "fulfilled" && file.value ? [file.value] : [])),
        ready: true,
      });
    },
    search: (query) => set({ query }),
    found() {
      const { query, words } = get();
      return query.trim() ? searchEmoji(groups, words, query, groupName) : groups;
    },
    nameOf: (emoji) => emojiName(emoji, get().words),
  };
}
