import type { WholeStorage } from "./ports";

const OWNER_KEY = "polyglot.owner";
const STASH_KEY = "polyglot.beforeTestAccount";
// Device preferences, not the learner's data: a shared computer keeps its menu width.
const DEVICE_KEYS: readonly string[] = ["web.sidebar"];

/** What a learner leaves on this device: settings, history, mentor chats, page titles. */
export interface AccountData {
  forget: () => void;
  /** From one test account to another: what the admin set aside waits on. */
  forgetTest: () => void;
  /** Sets the admin's data aside while a test account is open here, so coming back finds chats and history in place. */
  stash: () => void;
  restore: () => void;
  /**
   * Called on every sign-in. A session that simply expired leaves no sign-out behind,
   * so the next person on a shared device would otherwise read the last one's chats.
   */
  claim: (userId: number) => void;
}

export function createAccountData({ storage }: { storage: WholeStorage }): AccountData {
  const own = (keep: readonly string[]) => storage.keys().filter((key) => !keep.includes(key));
  function forgetBut(keep: readonly string[]): void {
    for (const key of own(keep)) storage.set(key, null);
  }
  const forget = () => forgetBut(DEVICE_KEYS);

  return {
    forget,
    forgetTest: () => forgetBut([...DEVICE_KEYS, STASH_KEY]),
    stash() {
      const kept = Object.fromEntries(own(DEVICE_KEYS).map((key) => [key, storage.get(key) ?? ""]));
      forget();
      // No room for a copy: the admin starts with a clean browser, as after signing in again.
      storage.set(STASH_KEY, JSON.stringify(kept));
    },
    restore() {
      const kept = JSON.parse(storage.get(STASH_KEY) ?? "{}") as Record<string, string>;
      forget();
      for (const [key, value] of Object.entries(kept)) storage.set(key, value);
    },
    claim(userId) {
      const owner = storage.get(OWNER_KEY);
      if (owner !== null && owner !== String(userId)) forget();
      storage.set(OWNER_KEY, String(userId));
    },
  };
}
