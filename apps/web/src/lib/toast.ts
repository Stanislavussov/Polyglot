import { ref } from "vue";

export const toastMessage = ref<string | null>(null);
export const toastFailed = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

const DONE_SHOWN_MS = 2000;
/** Long enough to read a list of words nobody was expecting. */
const FAILURE_SHOWN_MS = 6000;

function show(message: string, failed: boolean): void {
  // A failure may be the only trace of what was lost: nothing takes its place before its time is up.
  const unread = toastFailed.value ? toastMessage.value : null;
  if (unread && !failed) return;
  toastMessage.value = unread && unread !== message ? `${unread}\n${message}` : message;
  toastFailed.value = failed;
  clearTimeout(timer);
  timer = setTimeout(() => (toastMessage.value = null), failed ? FAILURE_SHOWN_MS : DONE_SHOWN_MS);
}

/** A short confirmation at the top of the screen; a newer one replaces the shown one, but never a failure. */
export const toast = (message: string): void => show(message, false);

/** Something shown as done turned out not to be. */
export const toastFailure = (message: string): void => show(message, true);
