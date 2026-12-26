import { updateNow } from "../platform/required-update";

const KEY = "polyglot.reloaded.";

/**
 * Loads a part of the site that is not saved with the page. A page opened before a deploy (an installed app stays open
 * for days) asks for a file the server no longer has, and no retry helps: only the new version does, so it is loaded.
 * One reload per failure: if the part is missing after it too, something else is wrong and the caller tells the learner.
 */
export async function loadPart<T>(name: string, load: () => Promise<T>): Promise<T> {
  try {
    const part = await load();
    markReloaded(name, false);
    return part;
  } catch (error) {
    if (navigator.onLine === false || !markReloaded(name, true)) throw error;
    try {
      await updateNow();
    } catch {
      markReloaded(name, false);
      throw error;
    }
    // The page is being replaced: neither a result nor an error may flash up before it goes.
    return new Promise<never>(() => undefined);
  }
}

/** False when it already was so, or when it cannot be remembered: a reload nobody counts could repeat for ever. */
function markReloaded(name: string, reloaded: boolean): boolean {
  try {
    const before = sessionStorage.getItem(KEY + name) !== null;
    if (reloaded && !before) sessionStorage.setItem(KEY + name, "1");
    else sessionStorage.removeItem(KEY + name);
    return before !== reloaded;
  } catch {
    return false;
  }
}
