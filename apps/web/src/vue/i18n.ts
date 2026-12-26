import { computed } from "vue";
import { client } from "./client";

const { language } = client;
export const t = language.t;
export const setLang = language.choose;
export const lang = computed(language.code);
export const langChosen = (): boolean => language.get().chosen;
