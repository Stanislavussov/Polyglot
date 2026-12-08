/**
 * Repeats `step` every `intervalMs` while it resolves true. A step that throws (offline, a deploy) counts as a try
 * and the loop goes on; after `maxTries` it stops and calls `onGiveUp`, so a stuck job cannot poll for ever.
 */
export function pollLoop(
  step: () => Promise<boolean>,
  options: { intervalMs: number; maxTries: number; onGiveUp: () => void },
): { start: () => void; stop: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tries = 0;
  let generation = 0;

  function schedule(run: number): void {
    timer = setTimeout(async () => {
      tries += 1;
      let again = true;
      try {
        again = await step();
      } catch {
        again = true;
      }
      if (run !== generation || !again) return;
      if (tries >= options.maxTries) {
        options.onGiveUp();
        return;
      }
      schedule(run);
    }, options.intervalMs);
  }

  return {
    start() {
      clearTimeout(timer);
      generation += 1;
      tries = 0;
      schedule(generation);
    },
    stop() {
      clearTimeout(timer);
      generation += 1;
    },
  };
}
