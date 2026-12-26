import type { SceneGame } from "./game.js";

/** Scenes are written by hand in these languages; every other interface language reads the English text. */
export const SKILL_TEXT_LANGS = ["en", "ru"] as const;
export type SkillTextLang = (typeof SKILL_TEXT_LANGS)[number];

export const SKILL_AIM_COUNT = 3;
export type SkillAims = readonly [string, string, string];

export interface SkillText {
  title: string;
  /** Where the learner finds themselves, said to them. */
  scene: string;
  /** Three things to say or ask. Each can be done in the chat itself. */
  aims: SkillAims;
}

/** One "I can ...": a scene to play with the app, the same for every language being learnt. */
export interface PathSkill {
  /** `B2.2.1`: stored with a learner, so never renumbered or given to another skill. */
  id: string;
  /**
   * For the model only: who it plays, what it knows and what it holds back. Whatever an aim has the learner ask, find
   * out or suggest is held back here in so many words: told "called Alex", the model said so before it could be asked.
   */
  partner: string;
  text: Readonly<Record<SkillTextLang, SkillText>>;
  game?: SceneGame;
}

export interface PathStage {
  id: string;
  title: Readonly<Record<SkillTextLang, string>>;
  skills: readonly PathSkill[];
}

type Words = readonly [title: string, scene: string, aims: SkillAims];

const toText = ([title, scene, aims]: Words): SkillText => ({ title, scene, aims });

export function skill(id: string, partner: string, en: Words, ru: Words): PathSkill {
  return { id, partner, text: { en: toText(en), ru: toText(ru) } };
}

/** A scene with a riddle, solved on a board. */
export function gameSkill(id: string, game: SceneGame, partner: string, en: Words, ru: Words): PathSkill {
  return { ...skill(id, partner, en, ru), game };
}
