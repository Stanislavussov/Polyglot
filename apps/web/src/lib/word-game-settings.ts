import { ref, watch } from "vue";

const KEY = "web.gameTranslation";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

/** Whether a word opened in a game shows its translation at once, or only when asked. Kept on this device, like the theme. */
export const showGameTranslation = ref(read());

watch(showGameTranslation, (shown) => {
  try {
    if (shown) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    // Private mode may refuse storage: the choice still holds for this visit.
  }
});
