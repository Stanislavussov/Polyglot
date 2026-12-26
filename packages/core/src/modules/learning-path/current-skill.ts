/** Ships to the browser through `@polyglot/core/current-skill`, so it imports nothing. */

/** The learner's words to themselves (`PathPlan.note`): a few lines, not a diary. */
export const PATH_NOTE_LENGTH = 300;

interface Skill {
  id: string;
  done: boolean;
}

export interface SkillPlan<S extends Skill> {
  stages: readonly { skills: readonly S[] }[];
  advice?: { focus: readonly string[] } | null;
}

/** Every skill of the level in the order to take them up: first those the advice puts first, then as they are written. */
export function skillsInTurn<S extends Skill>({ stages, advice }: SkillPlan<S>): S[] {
  const all = stages.flatMap(({ skills }) => skills);
  const first = (advice?.focus ?? []).flatMap((id) => all.find((skill) => skill.id === id) ?? []);
  return [...first, ...all.filter((skill) => !first.includes(skill))];
}

export function currentSkill<S extends Skill>(plan: SkillPlan<S>): S | null {
  return skillsInTurn(plan).find(({ done }) => !done) ?? null;
}
