import { isApiError, type UsedUp, usedUp } from "../lib/api-error";
import type { ExtractedPhrase } from "../lib/learn-types";
import { pollLoop } from "../lib/poll-loop";

// What a video and an article have in common: phrases are taken out of them in the background, which takes minutes.

const POLL_MS = 3000;
/** About ten minutes: past that the job is stuck or slow, and the page stops asking until the next visit. */
const MAX_POLLS = 200;

export interface Notices {
  limit: UsedUp | null;
  errorKey: string | null;
}
export const NO_NOTICES: Notices = { limit: null, errorKey: null };

/** `errors`: what the server's codes say here. */
export function noticeOf(error: unknown, errors: Record<string, string>): Partial<Notices> {
  const limit = usedUp(error);
  if (limit) return { limit };
  return { errorKey: (isApiError(error) && error.code && errors[error.code]) || "web.common.error" };
}

/** Asks again and again while `isWorkedOn` says so; begun twice, it goes on as it was. */
export function createWatch(isWorkedOn: () => Promise<boolean>, onGiveUp: () => void) {
  let watching = false;
  const poll = pollLoop(
    async () => {
      watching = await isWorkedOn();
      return watching;
    },
    {
      intervalMs: POLL_MS,
      maxTries: MAX_POLLS,
      onGiveUp() {
        watching = false;
        onGiveUp();
      },
    },
  );
  return {
    /** False: it was watched already. */
    begin(): boolean {
      if (watching) return false;
      watching = true;
      poll.start();
      return true;
    },
    stop: poll.stop,
  };
}

/** The same phrases with this one, or all of them, in the dictionary. */
export const withSaved = <Phrase extends ExtractedPhrase>(phrases: readonly Phrase[], id?: number): Phrase[] =>
  phrases.map((phrase) => (id === undefined || phrase.id === id ? { ...phrase, saved: true } : phrase));
