import { ApiError } from "./api";

/**
 * Phrases of a lesson on their way to the transcriber: several at once, so a slow answer never
 * holds the next phrase back, and each one retried through a dropped connection. The server
 * saves a phrase once however often it is sent (Task 92), so a retry is always safe.
 */

// Waits between tries; a phrase still failing after the last is lost rather than kept forever.
const RETRY_DELAYS_MS = [1000, 3000, 8000, 15_000];
// Answers that will not change on a retry: the lesson is closed, the minutes are spent, no access.
const FINAL_CODES = new Set(["lesson_ended", "talk_limit", "feature_locked", "not_found"]);

export interface UploadQueue<J> {
  add(job: J): void;
  /** Phrases queued or on their way. */
  pending(): number;
  /** Resolves once every phrase added so far was sent, lost or dropped. */
  drain(): Promise<void>;
}

export function createUploadQueue<J, R>(options: {
  send: (job: J) => Promise<R>;
  onSent: (job: J, result: R) => void;
  onLost?: (job: J) => void;
  /** The server refused for good (its code); nothing more is sent. */
  onStop?: (code: string) => void;
  concurrency?: number;
  wait?: (ms: number) => Promise<void>;
}): UploadQueue<J> {
  const concurrency = options.concurrency ?? 3;
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const waiting: J[] = [];
  let running = 0;
  let stopped = false;
  let idle: (() => void)[] = [];

  const settle = () => {
    if (running > 0 || waiting.length > 0) return;
    const resolvers = idle;
    idle = [];
    for (const resolve of resolvers) resolve();
  };

  async function attempt(job: J): Promise<void> {
    for (let tries = 0; ; tries++) {
      if (stopped) return;
      try {
        options.onSent(job, await options.send(job));
        return;
      } catch (err) {
        if (err instanceof ApiError && FINAL_CODES.has(err.code ?? "")) {
          if (!stopped) {
            stopped = true;
            waiting.length = 0;
            options.onStop?.(err.code ?? "");
          }
          return;
        }
        // A phrase the server will never take (too long, not a recording): sending it again changes nothing.
        if (err instanceof ApiError && err.status < 500) {
          options.onLost?.(job);
          return;
        }
        const delay = RETRY_DELAYS_MS[tries];
        if (delay === undefined) {
          options.onLost?.(job);
          return;
        }
        await wait(delay);
      }
    }
  }

  function pump(): void {
    while (!stopped && running < concurrency && waiting.length > 0) {
      const job = waiting.shift() as J;
      running++;
      void attempt(job).finally(() => {
        running--;
        pump();
        settle();
      });
    }
    settle();
  }

  return {
    add(job) {
      if (stopped) return;
      waiting.push(job);
      pump();
    },
    pending: () => running + waiting.length,
    drain: () =>
      new Promise<void>((resolve) => {
        idle.push(resolve);
        settle();
      }),
  };
}
