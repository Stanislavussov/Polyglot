import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

const KEY = "web.secondWay";

/** `offered`: the start page still has to say that a passkey is the learner's only way in. */
export interface SecondWay extends Store<{ offered: boolean }> {
  /** After signing up with a passkey. Kept on the device: the first steps come before the start page. */
  offer: () => void;
  /** Answered, either way: it is said once. */
  end: () => void;
  /** The learner will add one: the next look at Settings opens on the ways to sign in. */
  accept: () => void;
  takeSheet: () => boolean;
}

export function createSecondWay({ storage }: { storage: DeviceStorage }): SecondWay {
  const { get, set, subscribe } = createStore({ offered: storage.get(KEY) !== null });
  let sheetAsked = false;
  function end(): void {
    set({ offered: false });
    storage.set(KEY, null);
  }
  return {
    get,
    subscribe,
    offer: () => void storage.set(KEY, "1"),
    end,
    accept() {
      end();
      sheetAsked = true;
    },
    takeSheet() {
      const asked = sheetAsked;
      sheetAsked = false;
      return asked;
    },
  };
}
