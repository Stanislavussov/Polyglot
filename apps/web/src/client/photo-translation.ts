import type { PaidFeatureId } from "@polyglot/core/paid-features";
import { isApiError } from "../lib/api-error";
import { lockedFeature } from "../lib/locked-feature";
import type { PhotoTranslation as Found } from "../lib/types";
import type { Api } from "./api";
import type { DeviceStorage } from "./ports";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

// Languages the learner has once said "yes" to: in Turkey the question is asked on the first photo, not on each.
const CONFIRMED_KEY = "photo-languages";

const ERRORS: Record<string, string> = {
  no_text: "web.photo.nothing",
  own_language: "web.photo.ownLanguage",
  timeout: "web.photo.failed",
  photo_failed: "web.photo.failed",
};

export interface PhotoTranslationState {
  result: Found | null;
  busy: boolean;
  /** A text key. */
  errorKey: string | null;
  limit: { resetAt?: string } | null;
  /** The language named by the learner; null = let the AI find it. */
  chosen: string | null;
  /** The found language was confirmed, now or on an earlier photo, and is not in doubt. */
  settled: boolean;
}

export interface PhotoTranslation extends Store<PhotoTranslationState> {
  /** The photo as it is, or read again as the language the learner has named. */
  translate: (jpeg: Blob, from?: string | null) => Promise<void>;
  confirm: () => void;
  reset: () => void;
}

export const photoLanguage = ({ chosen, result }: PhotoTranslationState): string | null =>
  chosen ?? result?.sourceLang ?? null;

/** The languages to confirm among, the likeliest first; empty when there is nothing to ask. */
export const languageQuestion = ({ result, chosen, settled }: PhotoTranslationState): string[] =>
  !result || chosen || settled ? [] : [result.sourceLang, ...result.otherLangs];

const NOTHING: PhotoTranslationState = {
  result: null,
  busy: false,
  errorKey: null,
  limit: null,
  chosen: null,
  settled: false,
};

/** One photo's translation: the language is found by the AI, and the learner confirms or corrects it. */
export function createPhotoTranslation(
  ports: {
    api: Pick<Api, "photoTranslate">;
    settings: Pick<SettingsScreen, "isOwnLanguage">;
    storage: DeviceStorage;
  },
  onLocked: (feature: PaidFeatureId) => void,
): PhotoTranslation {
  const { api, settings, storage } = ports;
  const { get, set, subscribe } = createStore<PhotoTranslationState>(NOTHING);
  // Raised by every new request and by a new photo: a late answer about the one before is dropped.
  let round = 0;

  function confirmedBefore(): string[] {
    try {
      const kept: unknown = JSON.parse(storage.get(CONFIRMED_KEY) ?? "[]");
      return Array.isArray(kept) ? kept.filter((code) => typeof code === "string") : [];
    } catch {
      return [];
    }
  }
  const remember = (code: string) =>
    storage.set(CONFIRMED_KEY, JSON.stringify([...new Set([...confirmedBefore(), code])]));

  function reset(): void {
    round++;
    set(NOTHING);
  }

  return {
    get,
    subscribe,
    reset,
    async translate(jpeg, from = null) {
      reset();
      const mine = round;
      set({ chosen: from, busy: true });
      try {
        const result = await api.photoTranslate(jpeg, from);
        if (mine !== round) return;
        const { sourceLang, otherLangs } = result;
        const known = settings.isOwnLanguage(sourceLang) || confirmedBefore().includes(sourceLang);
        set({ result, settled: known && otherLangs.length === 0 });
        if (from) remember(from);
      } catch (error) {
        if (mine !== round) return;
        const locked = lockedFeature(error);
        const { code, body } = isApiError(error) ? error : { code: undefined, body: {} };
        if (locked) onLocked(locked);
        else if (code === "limit") set({ limit: { resetAt: body.resetAt } });
        else set({ errorKey: ERRORS[code ?? ""] ?? "web.common.error" });
      } finally {
        if (mine === round) set({ busy: false });
      }
    },
    confirm() {
      const { result } = get();
      if (result) remember(result.sourceLang);
      set({ settled: true });
    },
  };
}
