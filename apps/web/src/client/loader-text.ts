import type { LoaderPhrases } from "../lib/types";
import type { Api } from "./api";
import { createStore, type Store } from "./store";

// Same uneven schedule as the bot loader: move early, then space out as the wait grows.
const TICK_OFFSETS_MS = [3_000, 5_000, 7_000, 10_000, 15_000] as const;

function randomOf<T>(options: readonly T[]): T | undefined {
  return options[Math.floor(Math.random() * options.length)];
}

function pick(data: LoaderPhrases, stage: number, current: string): string {
  const stagePhrases = data.stages[Math.min(stage, data.stages.length - 1)] ?? [];
  const options = stagePhrases.filter((phrase) => !current.includes(phrase));
  const phrase = randomOf(options) ?? randomOf(stagePhrases);
  // No emoji on the web: the animated monster beside the phrase does that job.
  return phrase === undefined ? current : `${phrase}…`;
}

export interface LoaderText extends Store<{ text: string }> {
  start: () => Promise<void>;
  stop: () => void;
}

/** The bot's rotating wait phrase between `start` and `stop`; empty until the phrases arrive. */
export function createLoaderText(
  { api }: { api: Pick<Api, "loaderPhrases"> },
  onPhrase: () => void = () => undefined,
): LoaderText {
  const { get, set, subscribe } = createStore({ text: "" });
  let phrases: Promise<LoaderPhrases | null> | null = null;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let wait = 0;

  function loadPhrases(): Promise<LoaderPhrases | null> {
    phrases ??= api.loaderPhrases("translate").catch(() => {
      phrases = null;
      return null;
    });
    return phrases;
  }
  void loadPhrases();

  function stop(): void {
    wait++;
    timers.forEach(clearTimeout);
    timers = [];
    set({ text: "" });
  }

  return {
    get,
    subscribe,
    stop,
    async start() {
      stop();
      const mine = wait;
      const data = await loadPhrases();
      if (!data || mine !== wait) return;
      const say = (stage: number) => {
        const text = pick(data, stage, get().text);
        if (text === get().text) return;
        set({ text });
        onPhrase();
      };
      say(0);
      timers = TICK_OFFSETS_MS.map((offset, index) => setTimeout(() => say(index + 1), offset));
    },
  };
}
