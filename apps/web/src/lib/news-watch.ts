/** The answer comes from the server's memory, so this costs the database nothing. */
export const CHECK_MS = 20_000;

/**
 * Asks for the stamp at once and then every {@link CHECK_MS} between `start` and `stop`, and calls `onNews` when it is
 * not the one it saw last, a stop in between included. The very first stamp is only remembered: the page has just loaded.
 */
export function createNewsWatch(
  ask: () => Promise<string>,
  onNews: () => Promise<void>,
): { start: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seen: string | null = null;
  // An answer that comes after a stop belongs to nobody.
  let turn = 0;

  async function check(mine: number): Promise<void> {
    // Offline or a deploy: the next check finds out.
    const stamp = await ask().catch(() => null);
    if (mine !== turn) return;
    if (stamp !== null) {
      const news = seen !== null && seen !== stamp;
      seen = stamp;
      if (news) await onNews();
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
