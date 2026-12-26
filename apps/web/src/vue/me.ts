import { computed } from "vue";
import type { Me } from "../lib/types";
import { client } from "./client";

const { learner } = client;
export const me = computed<Me | null>({ get: () => learner.get().me, set: learner.change });
/** The plan as the menus write it; empty until it is known: "Free" for a guess was read as a lost subscription. */
export const planName = computed(() => me.value?.planLabel ?? "");
export const refreshMe = learner.refresh;
export const loadMe = learner.load;
