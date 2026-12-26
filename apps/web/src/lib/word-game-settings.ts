import { type Ref, ref, watch } from "vue";

/** A switch kept on this device, like the theme; on until the learner turns it off. */
function deviceSwitch(key: string): Ref<boolean> {
  const read = (): boolean => {
    try {
      return localStorage.getItem(key) !== "off";
    } catch {
      return true;
    }
  };
  const on = ref(read());
  watch(on, (value) => {
    try {
      if (value) localStorage.removeItem(key);
      else localStorage.setItem(key, "off");
    } catch {
      // Private mode may refuse storage: the choice still holds for this visit.
    }
  });
  return on;
}

/** Whether a word opened in a game shows its translation at once, or only when asked. */
export const showGameTranslation = deviceSwitch("web.gameTranslation");

/** Whether a word game says each word aloud once it is answered. One choice for all word games. */
export const gameVoiceOn = deviceSwitch("web.gameVoice");
