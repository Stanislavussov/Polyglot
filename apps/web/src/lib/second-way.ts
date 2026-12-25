import { ref } from "vue";

const KEY = "web.secondWay";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** The start page still has to say that a passkey is the learner's only way in. */
export const secondWayOffer = ref(read());

/** After signing up with a passkey. Kept on the device: the first steps come before the start page. */
export function offerSecondWay(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Not kept: Settings still says it.
  }
}

/** Answered, either way: it is said once. */
export function endSecondWayOffer(): void {
  secondWayOffer.value = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}

let sheetAsked = false;

/** The next look at Settings opens on the ways to sign in. */
export function askForSignInSheet(): void {
  sheetAsked = true;
}

export function takeSignInSheet(): boolean {
  const asked = sheetAsked;
  sheetAsked = false;
  return asked;
}
