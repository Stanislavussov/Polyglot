import { computed, ref, watch } from "vue";
import { me } from "./me-store";

const HIDDEN_KEY = "web.levelOffer.hidden";
const CACHE_KEY = "web.levelOffer";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage off: the invitation comes back on the next visit.
  }
}

const hidden = ref(read(HIDDEN_KEY) !== null);
// A repeat visit draws the page before the account arrives: the last known answer keeps the page from moving then.
const cached = read(CACHE_KEY) === "1";

/** The start page invites to the level test until it is taken, or the invitation is put away on this device. */
export const levelOffered = computed(() => !hidden.value && (me.value ? me.value.offersLevelTest === true : cached));

watch(
  () => me.value && me.value.offersLevelTest === true,
  (offered) => {
    if (offered !== null) write(CACHE_KEY, offered ? "1" : "0");
  },
);

export function hideLevelOffer(): void {
  hidden.value = true;
  write(HIDDEN_KEY, "1");
}
