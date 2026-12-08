const OWNER_KEY = "polyglot.owner";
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
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key !== null && !DEVICE_KEYS.has(key)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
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
