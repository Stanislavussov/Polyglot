import { isApiError } from "../lib/api-error";
import type { Box } from "../lib/photo-match";
import { findPrinted, plainWord } from "../lib/photo-match";
import {
  extendTo,
  grownBy,
  hasLetters,
  overlaps,
  type PlacedWord,
  rangeBoxes,
  rangeText,
  sameRange,
  type WordRange,
} from "../lib/photo-selection";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Photo } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";
import type { WordSaves } from "./word-saves";

/** Words added one after another are translated once, together. */
const ADD_PAUSE_MS = 600;

const ERRORS: Record<string, string> = {
  no_text: "web.photo.noText",
  no_languages: "web.translate.noLanguages",
  timeout: "web.photo.failed",
  photo_failed: "web.photo.failed",
  unknown_word: "web.photo.unknownWord",
  rejected: "web.photo.unknownWord",
  cannot_save: "web.photo.saveFailed",
};

export interface PhotoWord {
  id: number;
  text: string;
  /** Empty until it has come. */
  translation: string;
  sourceLang: string;
  /** Where it is printed; null until the device has found it, or when it cannot. */
  range: WordRange | null;
  /** Picked by the learner, not offered by the AI. */
  own: boolean;
  selected: boolean;
  saved: boolean;
}

export interface PhotoWordsState {
  reading: boolean;
  /** The device looks for the words on the photo; the list can be used meanwhile. */
  locating: boolean;
  canSave: boolean;
  pageLang: string;
  words: PhotoWord[];
  printed: readonly PlacedWord[];
  activeId: number | null;
  /** The selection while its end is being dragged. */
  draft: WordRange | null;
  limit: { reason: "plan"; resetAt?: string } | null;
  /** A text key. */
  errorKey: string | null;
}

/** A word drawn on the photo. */
export interface PhotoMark {
  id: number;
  taken: boolean;
  translation: string;
  boxes: Box[];
}

export const chosenWords = ({ words }: PhotoWordsState): PhotoWord[] =>
  words.filter((word) => word.selected && !word.saved);
export const activeWord = ({ words, activeId }: PhotoWordsState): PhotoWord | null =>
  words.find(({ id }) => id === activeId) ?? null;
/** A number is part of a phrase, but nothing to take by itself. */
export const tappableWords = ({ printed }: PhotoWordsState): PlacedWord[] =>
  printed.filter(({ text }) => hasLetters(text));

export function activeBoxes(state: PhotoWordsState): Box[] | null {
  const active = activeWord(state);
  const range = state.draft ?? active?.range;
  return active && range ? rangeBoxes(state.printed, range) : null;
}

const isTaken = ({ activeId }: PhotoWordsState, word: PhotoWord) => word.selected || word.saved || word.id === activeId;

const SWEPT = -1;

export function photoMarks(state: PhotoWordsState): PhotoMark[] {
  const { words, printed, draft, activeId } = state;
  const shown = words.flatMap((word) => {
    const held = draft !== null && word.id === activeId;
    const { id, range, translation } = word;
    return range && !held ? [{ id, range, taken: isTaken(state, word), translation }] : [];
  });
  // The translation of a phrase still being chosen is not known yet.
  if (draft) shown.push({ id: SWEPT, range: draft, taken: true, translation: "" });
  const taken = shown.filter((mark) => mark.taken);
  return (
    shown
      // A word offered inside a phrase the learner took is part of that phrase now.
      .filter((mark) => mark.taken || !taken.some((other) => overlaps(mark.range, other.range)))
      .map(({ range, ...mark }) => ({ ...mark, boxes: rangeBoxes(printed, range) }))
  );
}

const single = (index: number): WordRange => ({ from: index, to: index });

/** The printed word next to the active one, to add to it. */
export function neighbour(state: PhotoWordsState, side: "before" | "after"): string | null {
  const range = activeWord(state)?.range;
  if (!range || !grownBy(state.printed, range, side)) return null;
  return rangeText(state.printed, single(side === "before" ? range.from - 1 : range.to + 1)) || null;
}

export interface PhotoWords extends Store<PhotoWordsState> {
  /** An answer that comes later is dropped. */
  stop: () => void;
  /** From the list. */
  toggle: (id: number) => void;
  /** On the photo, by the place of a printed word; null beside all of them. A handle is held above its own word. */
  tap: (index: number | null, onHandle: boolean) => void;
  /** Stretches the selection from one printed word to another, until `drop` or `letGo`. */
  stretch: (from: number, to: number) => void;
  /** The same, by the end of the active word that is held. */
  drag: (side: "start" | "end", to: number) => void;
  drop: () => void;
  letGo: () => void;
  add: (side: "before" | "after") => void;
  save: () => void;
}

/** The words of one photo, for as long as it is on screen. `onLocked`: the plan no longer has them. */
export function createPhotoWords(
  ports: {
    api: Pick<Api, "photoWords">;
    language: Pick<Language, "t">;
    toasts: Pick<Toasts, "done">;
    wordSaves: Pick<WordSaves, "lookUp" | "save">;
  },
  { photo, onLocked }: { photo: Pick<Photo, "jpeg" | "printed">; onLocked: () => void },
): PhotoWords {
  const { api, language, toasts, wordSaves } = ports;
  const { get, set, subscribe } = createStore<PhotoWordsState>({
    reading: true,
    locating: false,
    canSave: true,
    pageLang: "",
    words: [],
    printed: [],
    activeId: null,
    draft: null,
    limit: null,
    errorKey: null,
  });
  let gone = false;
  let nextId = 0;
  /** The word being stretched turned out to be none: it goes when its handle is let go, not from under the finger. */
  let refused: (() => void) | null = null;

  const word = (text: string, translation: string, sourceLang: string): PhotoWord => ({
    id: nextId++,
    text,
    translation,
    sourceLang,
    range: null,
    own: false,
    selected: false,
    saved: false,
  });
  function edit(change: (word: PhotoWord) => Partial<PhotoWord> | null): void {
    set({ words: get().words.map((one) => ({ ...one, ...change(one) })) });
  }

  function showError(error: unknown): void {
    const { code, body } = isApiError(error) ? error : { code: undefined, body: {} };
    if (code === "limit") set({ limit: { reason: "plan", resetAt: body.resetAt } });
    else set({ errorKey: ERRORS[code ?? ""] ?? "web.common.error" });
  }

  async function read(): Promise<void> {
    try {
      const { sourceLang, canSave, words } = await api.photoWords(photo.jpeg);
      if (gone) return;
      set({
        pageLang: sourceLang,
        canSave,
        words: words.map(({ text, translation }) => word(text, translation, sourceLang)),
        locating: true,
      });
    } catch (error) {
      if (isApiError(error) && error.code === "feature_locked") onLocked();
      else showError(error);
      return;
    } finally {
      set({ reading: false });
    }
    // The list is already usable; the marks on the photo join it when the device has found the words.
    try {
      const printed = await photo.printed(get().pageLang);
      if (gone) return;
      set({ printed });
      edit(({ text }) => {
        const place = findPrinted(text, printed);
        return place && { range: single(printed.indexOf(place)) };
      });
    } catch {
      // The words cannot be shown on the photo; the list has them all.
    } finally {
      set({ locating: false });
    }
  }

  /** Takes these printed words together: the word or phrase that is already here, else a new one. */
  function take(range: WordRange, pause = 0): void {
    const { printed, words, canSave, pageLang } = get();
    const text = rangeText(printed, range);
    if (!hasLetters(text)) return;
    const key = plainWord(text);
    const known = words.find(
      (other) => (other.range && sameRange(other.range, range)) || plainWord(other.text) === key,
    );
    const taken = known ?? { ...word(text, "", pageLang), own: true };
    // The phrase takes the place of the pieces it covers, or both would be saved.
    const covered = (other: PhotoWord) =>
      other.id !== taken.id && !other.saved && other.range !== null && overlaps(other.range, range);
    set({
      limit: null,
      errorKey: null,
      activeId: taken.id,
      words: (known ? words : [...words, taken])
        .filter((other) => !(other.own && covered(other)))
        .map((other) => {
          // Of a word printed twice, the one under the finger is marked.
          if (other.id === taken.id) return { ...other, range, selected: other.selected || (canSave && !other.saved) };
          return covered(other) ? { ...other, selected: false } : other;
        }),
    });
    if (!taken.translation) void translate(taken, pause);
  }

  async function translate({ id, text }: PhotoWord, pause: number): Promise<void> {
    if (pause > 0) await new Promise<void>((resolve) => setTimeout(resolve, pause));
    // Already part of a longer phrase.
    if (gone || !get().words.some((other) => other.id === id)) return;
    try {
      const { translation, sourceLang } = await wordSaves.lookUp(text, get().pageLang);
      edit((other) => (other.text === text ? { translation, sourceLang } : null));
    } catch (error) {
      if (gone) return;
      const drop = () => {
        const { words } = get();
        const left = words.filter((other) => other.text !== text || other.saved || other.translation);
        set({ words: left });
        // Nobody waits for a phrase that has been changed since.
        if (left.length < words.length) showError(error);
      };
      if (get().draft && get().activeId === id) refused = drop;
      else drop();
    }
  }

  function letGo(): void {
    set({ draft: null });
    refused?.();
    refused = null;
  }

  function stretch(from: number, to: number): void {
    set({ draft: extendTo(get().printed, from, to) });
  }

  void read();

  return {
    get,
    subscribe,
    stop: () => {
      gone = true;
    },
    toggle(id) {
      const picked = get().words.find((other) => other.id === id);
      if (!picked || picked.saved || !get().canSave) return;
      edit((other) => (other.id === id ? { selected: !picked.selected } : null));
      set({ activeId: picked.selected ? null : id });
    },
    tap(index, onHandle) {
      const state = get();
      if (index === null) return set({ activeId: null });
      const here = single(index);
      const covering = state.words.filter(
        (other) => isTaken(state, other) && other.range && overlaps(other.range, here),
      );
      const tapped = covering.find(({ id }) => id === state.activeId) ?? covering[0];
      if (!tapped) return take(here);
      if (tapped.id !== state.activeId) return set({ activeId: tapped.id });
      if (onHandle) return;
      edit((other) => (other.id === tapped.id ? { selected: false } : null));
      set({ activeId: null });
    },
    stretch,
    drag(side, to) {
      const range = activeWord(get())?.range;
      if (range) stretch(side === "start" ? range.to : range.from, to);
    },
    drop() {
      const { draft } = get();
      if (draft) take(draft);
      letGo();
    },
    letGo,
    add(side) {
      const state = get();
      const range = activeWord(state)?.range;
      const grown = range && grownBy(state.printed, range, side);
      if (grown) take(grown, ADD_PAUSE_MS);
    },
    save() {
      const batch = chosenWords(get());
      const saved = new Set(batch.map(({ id }) => id));
      set({ limit: null, errorKey: null, activeId: null });
      edit(({ id }) => (saved.has(id) ? { saved: true, selected: false } : null));
      toasts.done(language.t("web.photo.saved", { count: batch.length }));
      wordSaves.save(batch, ({ id }, error) => {
        // Without a translation by now it is no word after all.
        set({ words: get().words.filter((other) => other.id !== id || other.translation) });
        edit((other) => (other.id === id ? { saved: false, selected: true } : null));
        showError(error);
      });
    },
  };
}
