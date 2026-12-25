const RETRY_AFTER_MS = 10 * 60 * 1000;

/**
 * Work that everyone waits for and nobody should start twice: calls with the same key join the one under way.
 * After a failure the key rests, so every open page does not send a blocked provider another round of requests.
 */
export function createSharedRun<T>(now: () => Date = () => new Date()) {
  const running = new Map<string, Promise<T>>();
  const failedAt = new Map<string, number>();

  return (key: string, work: () => Promise<T>): Promise<T> => {
    const current = running.get(key);
    if (current) return current;
    if (now().getTime() - (failedAt.get(key) ?? Number.NEGATIVE_INFINITY) < RETRY_AFTER_MS) {
      return Promise.reject(new Error(`"${key}" failed a moment ago and is resting`));
    }
    const run = work()
      .then((result) => {
        failedAt.delete(key);
        return result;
      })
      .catch((error: unknown) => {
        failedAt.set(key, now().getTime());
        throw error;
      })
      .finally(() => running.delete(key));
    running.set(key, run);
    return run;
  };
}
