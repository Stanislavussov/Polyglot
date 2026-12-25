const OWNER_KEY = "polyglot.owner";
const STASH_KEY = "polyglot.beforeTestAccount";
// Device preferences, not the learner's data: a shared computer keeps its menu width.
const DEVICE_KEYS = new Set(["web.sidebar"]);

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Wipes what a learner left in this browser: settings cache, history, mentor chats, page titles. */
export function forgetAccountData(): void {
  forgetExcept(DEVICE_KEYS);
}

/** From one test account to another: what the admin set aside waits on. */
export function forgetTestAccountData(): void {
  forgetExcept(new Set([...DEVICE_KEYS, STASH_KEY]));
}

function forgetExcept(kept: ReadonlySet<string>): void {
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key !== null && !kept.has(key)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}

/** Sets the admin's data aside while a test account is open here, so coming back finds chats and history in place. */
export function stashAccountData(): void {
  const store = storage();
  if (!store) return;
  const kept = Object.fromEntries(
    Array.from({ length: store.length }, (_, i) => store.key(i) ?? "")
      .filter((key) => !DEVICE_KEYS.has(key))
      .map((key) => [key, store.getItem(key) ?? ""]),
  );
  forgetAccountData();
  try {
    store.setItem(STASH_KEY, JSON.stringify(kept));
  } catch {
    // No room for a copy: the admin starts with a clean browser, as after signing in again.
  }
}

export function restoreAccountData(): void {
  const store = storage();
  if (!store) return;
  const kept = JSON.parse(store.getItem(STASH_KEY) ?? "{}") as Record<string, string>;
  forgetAccountData();
  for (const [key, value] of Object.entries(kept)) store.setItem(key, value);
}

/**
 * Called on every sign-in. A session that simply expired leaves no sign-out behind,
 * so the next person on a shared device would otherwise read the last one's chats.
 */
export function claimDevice(userId: number): void {
  const store = storage();
  if (!store) return;
  const owner = store.getItem(OWNER_KEY);
  if (owner !== null && owner !== String(userId)) forgetAccountData();
  try {
    store.setItem(OWNER_KEY, String(userId));
  } catch {
    // Not persisted: the next sign-in clears to be safe.
  }
}
