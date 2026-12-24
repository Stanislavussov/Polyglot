/** The answer comes from the server's memory, so this costs the database nothing. */
export const CHECK_MS = 20_000;
/** The refresh does ask the database: while it fails, trying for ever would keep the database awake. */
export const MAX_REFRESHES = 3;

/**
 * Asks for the stamp at once and then every {@link CHECK_MS} between `start` and `stop`, and calls `refresh` when it is
 * not the one it saw last, a stop in between included. The very first stamp is only remembered: the page has just loaded.
 * `ask` answers null when the server refuses: nothing is asked again until the next `start`.
 */
export function createNewsWatch(
  ask: () => Promise<string | null>,
  refresh: () => Promise<void>,
): { start: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seen: string | null = null;
  let failed = 0;
  // An answer that comes after a stop belongs to nobody.
  let turn = 0;

  async function check(mine: number): Promise<void> {
    // Offline or a deploy: the next check finds out.
    const stamp = await ask().catch(() => undefined);
    if (mine !== turn || stamp === null) return;
    if (stamp !== undefined) {
      const done =
        seen === null ||
        seen === stamp ||
        (await refresh().then(
          () => true,
          () => false,
        ));
      // Only a finished refresh makes the news old; a failed one is tried again.
      failed = done ? 0 : failed + 1;
      if (done || failed >= MAX_REFRESHES) {
        seen = stamp;
        failed = 0;
      }
    }
    if (mine === turn) timer = setTimeout(check, CHECK_MS, mine);
  }

  function stop(): void {
    turn += 1;
    clearTimeout(timer);
  }

  return {
    start() {
      stop();
      void check(turn);
    },
    stop,
  };
}
