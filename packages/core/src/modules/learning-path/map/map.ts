import { CEFR_LEVELS, type CefrLevel } from "../../../shared/cefr.js";
import { A1_STAGES } from "./a1.js";
import { A2_STAGES } from "./a2.js";
import { B1_STAGES } from "./b1.js";
import { B2_STAGES } from "./b2.js";
import { C1_STAGES } from "./c1.js";
import { C2_STAGES } from "./c2.js";
import { type PathSkill, type PathStage, SKILL_TEXT_LANGS, type SkillTextLang } from "./types.js";

const STAGES: Readonly<Record<CefrLevel, readonly PathStage[]>> = {
  A1: A1_STAGES,
  A2: A2_STAGES,
  B1: B1_STAGES,
  B2: B2_STAGES,
  C1: C1_STAGES,
  C2: C2_STAGES,
};

const LEVEL_OF_SKILL = new Map(
  CEFR_LEVELS.flatMap((level) =>
    STAGES[level].flatMap(({ skills }) => skills.map((skill) => [skill.id, { level, skill }] as const)),
  ),
);

export const PATH_SKILL_IDS: readonly string[] = [...LEVEL_OF_SKILL.keys()];

export function pathStages(level: CefrLevel): readonly PathStage[] {
  return STAGES[level];
}

export function findSkill(id: string): { level: CefrLevel; skill: PathSkill } | null {
  return LEVEL_OF_SKILL.get(id) ?? null;
}

export function skillTextLang(interfaceLang: string): SkillTextLang {
  return SKILL_TEXT_LANGS.find((lang) => lang === interfaceLang) ?? "en";
}

/** What learners ticked while a level was four broad steps (until 2026-12-26), where a stage says the same thing. */
const STAGE_OF_OLD_STEP: Readonly<Record<string, string>> = {
  "A1-1": "A1.1",
  "A1-4": "A1.2",
  "A1-2": "A1.3",
  "B1-1": "B1.1",
  "B1-2": "B1.2",
  "B2-1": "B2.1",
  "B2-2": "B2.2",
  "B2-3": "B2.3",
};

export function doneSkills(stored: readonly string[]): Set<string> {
  const old = stored.flatMap((id) => STAGE_OF_OLD_STEP[id] ?? []);
  return new Set(PATH_SKILL_IDS.filter((id) => stored.includes(id) || old.some((stage) => id.startsWith(`${stage}.`))));
}
