import { ref, shallowRef } from "vue";
import { ApiError } from "../platform/api";

/**
 * Saving things that are not in the dictionary yet, each once, by a key; a failure is told at its own row.
 * `atOnce`: shown as saved before the server answers and taken back if it refuses, for a save that only has to be stored.
 */
export function useSaves({ atOnce = false } = {}) {
  const saved = shallowRef<ReadonlySet<string>>(new Set());
  const failed = ref<string | null>(null);
  /** The day's translations are used up: the failed row says so. */
  const limit = shallowRef<{ resetAt?: string } | null>(null);
  const saving = ref(new Set<string>());
  const mark = (keys: readonly string[]) => {
    saved.value = new Set([...saved.value, ...keys]);
  };

  async function save(key: string, send: () => Promise<unknown>): Promise<void> {
    if (saving.value.has(key) || saved.value.has(key)) return;
    saving.value.add(key);
    if (failed.value === key) failed.value = null;
    if (atOnce) mark([key]);
    try {
      await send();
      mark([key]);
    } catch (error) {
      saved.value = new Set([...saved.value].filter((other) => other !== key));
      failed.value = key;
      limit.value = error instanceof ApiError && error.code === "limit" ? { resetAt: error.body.resetAt } : null;
    } finally {
      saving.value.delete(key);
    }
  }

  return { failed, limit, mark, save, saved, saving };
}
