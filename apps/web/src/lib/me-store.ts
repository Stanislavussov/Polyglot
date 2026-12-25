import { computed, ref } from "vue";
import { api } from "./api";
import { setOwnMonster } from "./own-monster";
import type { Me } from "./types";

/** The signed-in learner, asked once per page load and shared by the shell, its menus and Settings. */
export const me = ref<Me | null>(null);
/** The learner's plan as the menus write it: "Free", "Pro". */
export const planName = computed(() => {
  const value = me.value?.plan ?? "free";
  return value.charAt(0).toUpperCase() + value.slice(1);
});
let pending: Promise<Me | null> | null = null;

/** After the plan changed on this page; waits for an answer already on its way, which would bring the old locks back. */
export function refreshMe(): Promise<Me | null> {
  pending = (pending ?? Promise.resolve(null)).then(fetchMe);
  return pending;
}

export function loadMe(): Promise<Me | null> {
  pending ??= fetchMe();
  return pending;
}

function fetchMe(): Promise<Me | null> {
  return api
    .me()
    .then((value) => {
      me.value = value;
      setOwnMonster(value.profile?.monster ?? null);
      return value;
    })
    .catch(() => null);
}
