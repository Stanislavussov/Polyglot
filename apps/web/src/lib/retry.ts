/** Runs `task` again after each pause while it fails; the last failure is thrown. */
export async function withRetries<T>(task: () => Promise<T>, pausesMs: readonly number[]): Promise<T> {
  for (const pause of pausesMs) {
    try {
      return await task();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  }
  return task();
}
