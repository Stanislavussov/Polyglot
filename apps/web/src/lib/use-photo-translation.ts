import { computed, ref } from "vue";
import { api } from "../platform/api";
import { type PaidFeatureEmits } from "../vue/paid-features";
import { isOwnLanguage } from "../vue/settings";
import { ApiError } from "./api-error";
import { lockedFeature } from "./locked-feature";
import type { PhotoTranslation } from "./types";

// Languages the learner has once said "yes" to: in Turkey the question is asked on the first photo, not on each.
const CONFIRMED_KEY = "photo-languages";

function confirmedBefore(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(CONFIRMED_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((code) => typeof code === "string") : [];
  } catch {
    return [];
  }
}

function remember(code: string): void {
  try {
    localStorage.setItem(CONFIRMED_KEY, JSON.stringify([...new Set([...confirmedBefore(), code])]));
  } catch {
    // Storage off: the question comes back with the next photo.
  }
}

const ERRORS: Record<string, string> = {
  no_text: "web.photo.nothing",
  own_language: "web.photo.ownLanguage",
  timeout: "web.photo.failed",
  photo_failed: "web.photo.failed",
};

/** One photo's translation: the language is found by the AI, and the learner confirms or corrects it. */
export function usePhotoTranslation(onLocked: (...args: PaidFeatureEmits["locked"]) => void) {
  const result = ref<PhotoTranslation | null>(null);
  const busy = ref(false);
  const errorKey = ref<string | null>(null);
  const limit = ref<{ resetAt?: string } | null>(null);
  /** The language named by the learner; null = let the AI find it. */
  const chosen = ref<string | null>(null);
  const settled = ref(false);
  // Raised by every new request and by a new photo: a late answer about the one before is dropped.
  let round = 0;

  const language = computed(() => chosen.value ?? result.value?.sourceLang ?? null);

  /** The languages to confirm among, the likeliest first; empty when there is nothing to ask. */
  const question = computed<string[]>(() => {
    const found = result.value;
    if (!found || chosen.value || settled.value) return [];
    const known = isOwnLanguage(found.sourceLang) || confirmedBefore().includes(found.sourceLang);
    return known && found.otherLangs.length === 0 ? [] : [found.sourceLang, ...found.otherLangs];
  });

  function reset(): void {
    round++;
    result.value = null;
    busy.value = false;
    errorKey.value = null;
    limit.value = null;
    chosen.value = null;
    settled.value = false;
  }

  /** The photo as it is, or read again as the language the learner has named. */
  async function translate(jpeg: Blob, from: string | null = null): Promise<void> {
    reset();
    const mine = round;
    chosen.value = from;
    busy.value = true;
    try {
      const found = await api.photoTranslate(jpeg, from);
      if (mine !== round) return;
      result.value = found;
      if (from) remember(from);
    } catch (err) {
      if (mine !== round) return;
      const locked = lockedFeature(err);
      if (locked) onLocked(locked);
      else if (err instanceof ApiError && err.code === "limit") limit.value = { resetAt: err.body.resetAt };
      else errorKey.value = (err instanceof ApiError && err.code && ERRORS[err.code]) || "web.common.error";
    } finally {
      if (mine === round) busy.value = false;
    }
  }

  function confirm(): void {
    if (result.value) remember(result.value.sourceLang);
    settled.value = true;
  }

  return { result, busy, errorKey, limit, language, question, translate, confirm, reset };
}
