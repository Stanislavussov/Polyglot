import type { GameStages } from "../client/game-ports";
import { loadPart } from "./load-part";

/** Drawn by modules of their own, loaded when a game begins: no other page carries them. */
export const gameStages: GameStages = {
  async run(surface, options) {
    const { startRunEngine } = await loadPart("run-engine", () => import("./phrase-run/engine"));
    return startRunEngine({ ...options, canvas: surface as HTMLCanvasElement });
  },
  async slope(surface, options) {
    const { startSlope } = await loadPart("slope-game", () => import("./slope/game"));
    return startSlope({ ...options, canvas: surface as HTMLCanvasElement });
  },
};
