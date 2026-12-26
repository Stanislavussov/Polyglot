import { computed } from "vue";
import { client } from "./client";

export { sameMonster } from "../client/own-monster";

export const ownMonster = computed(() => client.ownMonster.get().monster);
export const restoreOwnMonster = client.ownMonster.restore;
export const setOwnMonster = client.ownMonster.choose;
