/** The refresh asks the database: while it fails, trying for ever would keep the database awake. */
export const MAX_REFRESHES = 3;
export const RETRY_MS = 20_000;
/** Pauses before a refused connection is opened again: long enough together for a deploy, then the learner's return. */
export const REOPEN_MS = [10_000, 30_000, 60_000, 120_000] as const;

export interface StreamHandlers {
  stamp: (stamp: string) => void;
  /** The server turned the connection down. One that merely broke is opened again by the browser. */
  refused: () => void;
}

/**
 * Holds the server's stream open between `start` and `stop`, and calls `refresh` when a stamp is not the one seen last,
 * a stop in between included. The very first stamp is only remembered: the page has just loaded.
 */
export function createNewsStream(
  open: (handlers: StreamHandlers) => () => void,
  refresh: () => Promise<void>,
): { start: () => void; stop: () => void } {
  let close: (() => void) | undefined;
  let reopening: ReturnType<typeof setTimeout> | undefined;
  let refusals = 0;
  let seen: string | null = null;
  let latest: string | null = null;
  let refreshing = false;

  async function catchUp(): Promise<void> {
    if (refreshing) return;
    refreshing = true;
    let failed = 0;
    while (close && seen !== latest) {
      const target = latest;
      const done = await refresh().then(
        () => true,
        () => false,
      );
      failed = done ? 0 : failed + 1;
      // Only a finished refresh makes the news old; a failed one is tried again.
      if (done || failed >= MAX_REFRESHES) seen = target;
      else await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    refreshing = false;
  }

  function connect(): void {
    close = open({
      stamp(stamp) {
        refusals = 0;
        latest = stamp;
        seen ??= stamp;
        void catchUp();
      },
      refused() {
        const delay = REOPEN_MS[refusals];
        refusals += 1;
        if (delay !== undefined) reopening = setTimeout(connect, delay);
      },
    });
  }

  function stop(): void {
    clearTimeout(reopening);
    close?.();
    close = undefined;
  }

  return {
    start() {
      stop();
      refusals = 0;
      connect();
    },
    stop,
  };
}
