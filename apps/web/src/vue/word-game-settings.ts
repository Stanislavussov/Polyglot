import { computed } from "vue";
import type { GameSwitchesState } from "../client/game-switches";
import { client } from "./client";

const switchOf = (name: keyof GameSwitchesState) =>
  computed<boolean>({
    get: () => client.gameSwitches.get()[name],
    set: (on) => client.gameSwitches.turn(name, on),
  });

export const showGameTranslation = switchOf("translation");
export const gameVoiceOn = switchOf("voice");
