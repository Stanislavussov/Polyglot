/** Runs `task` one at a time: however often it is asked for meanwhile, it runs once more after that. */
export function oneAtATime(task: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;

  async function run(): Promise<void> {
    do {
      again = false;
      await task();
    } while (again);
  }

  return () => {
    if (running) again = true;
    else {
      running = run().finally(() => {
        running = null;
      });
    }
    return running as Promise<void>;
  };
}
