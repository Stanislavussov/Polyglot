import type { SkillTextLang } from "./types.js";

/**
 * A scene with a riddle in it: the character knows something the learner does not, the learner finds it out by asking and
 * then acts on it on a board: hands over a backpack, walks to a house, looks under the bed. That act is the scene's last
 * aim, and it is judged here and not by the model. One secret of several is dealt each time the scene is played.
 */
export interface SceneGame {
  secrets: number;
  answers: number;
  isRight(secret: number, answer: number): boolean;
  /** For the model: the secret, and how to be asked about it. */
  brief(secret: number): string;
  /** For the model: what the learner has just done, and how to take it. */
  outcome(secret: number, answer: number): string;
  view(lang: SkillTextLang): GameView;
}

/** The board as the learner sees it. */
export type GameView = {
  how: string;
  /** The act, on its button. */
  give: string;
  secrets: number;
  /** Every answer in words. */
  answers: string[];
} & (
  | { kind: "shelf"; things: { color: string; size: string; detail: string; inside: string }[] }
  | { kind: "map"; start: string }
  | { kind: "flat"; rooms: { name: string; spots: string[] }[] }
  | { kind: "week"; days: { short: string; plan: string | null }[] }
  | { kind: "stall"; goods: string[][] }
);
