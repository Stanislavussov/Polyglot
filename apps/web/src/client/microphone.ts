import type { Recorder } from "./ports";
import { createStore, type Store } from "./store";

/** One switch for every box: once the server says voice is off, no box offers the microphone again. */
export interface Microphone extends Store<{ available: boolean }> {
  off: () => void;
}

export function createMicrophone({ recorder }: { recorder: Pick<Recorder, "available"> }): Microphone {
  const { get, set, subscribe } = createStore({ available: recorder.available() });
  return { get, subscribe, off: () => set({ available: false }) };
}
