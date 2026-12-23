import { type Ref, ref } from "vue";
import { ApiError } from "./api";

/** Results of played words on their way to the server: each arrives once, and one it did not take is kept and retried. */
export function useResultQueue<T>(unsent: Ref<T[]>, post: (result: T) => Promise<void>, remember: () => void) {
  const saveFailed = ref(false);
  let sending: Promise<void> | null = null;

  async function sendAll(): Promise<void> {
    for (let next = unsent.value[0]; next; next = unsent.value[0]) {
      try {
        await post(next);
      } catch (error) {
        // Deleted elsewhere in the meantime: there is no schedule left to update.
        if (!(error instanceof ApiError && error.status === 404)) {
          saveFailed.value = true;
          return;
        }
      }
      unsent.value = unsent.value.slice(1);
      remember();
    }
    saveFailed.value = false;
  }

  /** One queue at a time: two would send the same word twice. */
  function send(): Promise<void> {
    sending ??= sendAll().finally(() => {
      sending = null;
    });
    return sending;
  }

  return { saveFailed, send };
}
