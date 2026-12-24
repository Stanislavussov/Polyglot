import { ref } from "vue";
import { api } from "./api";
import { setOwnMonster } from "./own-monster";
import type { Me } from "./types";

/** The signed-in learner, asked once per page load and shared by the shell, its menus and Settings. */
export const me = ref<Me | null>(null);
let pending: Promise<Me | null> | null = null;

/** After the plan changed on this page, or friends did something; waits for an answer already on its way, which would bring the old locks back. */
export function refreshMe(): Promise<Me | null> {
  pending = (pending ?? Promise.resolve(null)).then(fetchMe);
  return pending;
}

export function loadMe(): Promise<Me | null> {
  pending ??= fetchMe();
  return pending;
}

function fetchMe(): Promise<Me | null> {
  return (
    api
      .me()
      .then((value) => {
        me.value = value;
        setOwnMonster(value.profile?.monster ?? null);
        return value;
      })
      // Offline for a moment: whoever asks next still gets the learner we know.
      .catch(() => me.value)
  );
}
