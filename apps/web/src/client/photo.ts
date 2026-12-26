import { FEATURE_GATES, type FeatureGate } from "@polyglot/core/paid-features";
import type { PlanRowId } from "../lib/plan-rows";
import type { Access } from "./access";
import type { Learner } from "./learner";
import type { Offers } from "./offers";
import { createPhotoTranslation, type PhotoTranslation } from "./photo-translation";
import { createPhotoWords, type PhotoWords } from "./photo-words";
import type { Photo, Photos } from "./ports";
import { createStore, type Store } from "./store";

export type PhotoMode = "translate" | "words";

export interface PhotoState {
  open: boolean;
  photo: Photo | null;
  preparing: boolean;
  badFile: boolean;
  /** The list of languages is open. */
  picking: boolean;
  mode: PhotoMode;
  /** The tabs seen for this photo: each asks the AI only when first opened, and keeps its answer after. */
  opened: ReadonlySet<PhotoMode>;
  words: PhotoWords | null;
}

export interface PhotoScreen extends Store<PhotoState> {
  translation: PhotoTranslation;
  /** What can be done with a photo; `gem`: not in the learner's plan. */
  tabs: () => { mode: PhotoMode; gem: boolean }[];
  /** Nothing here is theirs yet: this is what the plans are opened for. */
  locked: () => PlanRowId | null;
  take: (file: Blob) => Promise<void>;
  show: (mode: PhotoMode) => void;
  togglePicking: () => void;
  /** Null: the AI finds the language again. */
  read: (lang: string | null) => void;
  confirm: () => void;
  close: () => void;
}

const EMPTY = {
  photo: null,
  preparing: false,
  badFile: false,
  picking: false,
  opened: new Set<PhotoMode>(),
  words: null,
} satisfies Partial<PhotoState>;

/** A photo in the translator: translated whole, or read for words to save. */
export function createPhoto(
  ports: {
    access: Pick<Access, "of">;
    learner: Pick<Learner, "refresh">;
    offers: Pick<Offers, "show">;
    photos: Photos;
  } & Parameters<typeof createPhotoTranslation>[0] &
    Parameters<typeof createPhotoWords>[0],
): PhotoScreen {
  const { access, learner, offers, photos } = ports;
  const { get, set, subscribe } = createStore<PhotoState>({ ...EMPTY, open: false, mode: "translate" });
  let round = 0;

  const gateOf = (mode: PhotoMode): FeatureGate =>
    FEATURE_GATES[access.of(mode === "translate" ? "photoTranslate" : "photo")];
  const tabs = () =>
    (["translate", "words"] as const)
      .filter((mode) => gateOf(mode).shown)
      .map((mode) => ({
        mode,
        gem: gateOf(mode).gem,
      }));

  const translation = createPhotoTranslation(ports, (feature) => {
    // The plan ended while the page stood open: the words are still theirs, unless they went with it.
    if (access.of("photo") === "ok") enter("words");
    else close();
    offers.show(feature);
  });

  function onWordsLocked(): void {
    close();
    void learner.refresh();
    offers.show("photo");
  }

  function clear(): void {
    round++;
    translation.reset();
    get().words?.stop();
    set(EMPTY);
  }

  function close(): void {
    set({ open: false });
    clear();
  }

  function enter(mode: PhotoMode): void {
    const { photo, opened } = get();
    set({ mode, picking: false });
    if (!photo || opened.has(mode)) return;
    set({ opened: new Set([...opened, mode]) });
    if (mode === "translate") void translation.translate(photo.jpeg);
    else set({ words: createPhotoWords(ports, { photo, onLocked: onWordsLocked }) });
  }

  return {
    get,
    subscribe,
    translation,
    tabs,
    locked() {
      if (!tabs().every(({ gem }) => gem)) return null;
      return gateOf("words").opensPlans ? "photo" : "photoTranslate";
    },
    async take(file) {
      const before = get().open ? get().mode : null;
      clear();
      const mine = round;
      set({ open: true, preparing: true });
      try {
        const photo = await photos.open(file);
        if (mine !== round) return;
        set({ photo });
        // The learner starts where the photo already gives them something.
        const theirs = tabs().flatMap(({ mode, gem }) => (gem ? [] : [mode]));
        const first = before && theirs.includes(before) ? before : theirs[0];
        if (first) enter(first);
      } catch {
        if (mine === round) set({ badFile: true });
      } finally {
        if (mine === round) set({ preparing: false });
      }
    },
    show(mode) {
      if (gateOf(mode).opensPlans) offers.show(mode === "translate" ? "photoTranslate" : "photo");
      else enter(mode);
    },
    togglePicking: () => set({ picking: !get().picking }),
    read(lang) {
      set({ picking: false });
      const { photo } = get();
      if (photo) void translation.translate(photo.jpeg, lang);
    },
    confirm: translation.confirm,
    close,
  };
}
