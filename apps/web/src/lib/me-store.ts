import { ref } from "vue";
import { api } from "./api";
import { setOwnMonster } from "./own-monster";
import type { Me } from "./types";

/** The signed-in learner, asked once per page load and shared by the shell, its menus and Settings. */
export const me = ref<Me | null>(null);
let pending: Promise<Me | null> | null = null;

export function loadMe(): Promise<Me | null> {
  pending ??= api
    .me()
    .then((value) => {
      me.value = value;
      setOwnMonster(value.profile?.monster ?? null);
      return value;
    })
    .catch(() => null);
  return pending;
}
