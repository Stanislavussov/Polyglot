import type { LearnerProfile, LearnerProfileRepository } from "../../ports/learner-profile.repository.js";
import { randomNicknames } from "./nickname-presets.js";
import { checkNickname, DEFAULT_MONSTER, type Monster, type NicknameProblem, readMonster } from "./rules.js";

export type SaveProfileOutcome =
  | { status: "saved"; profile: LearnerProfile }
  | { status: "invalid_nickname"; problem: NicknameProblem }
  | { status: "nickname_taken" };

export async function saveLearnerProfile(
  profiles: LearnerProfileRepository,
  userId: number,
  input: LearnerProfile,
): Promise<SaveProfileOutcome> {
  const check = checkNickname(input.nickname);
  if (!check.ok) return { status: "invalid_nickname", problem: check.problem };
  const profile = { nickname: check.nickname, monster: readMonster(input.monster) };
  const outcome = await profiles.save(userId, { ...profile, nicknameKey: check.key });
  return outcome === "saved" ? { status: "saved", profile } : { status: "nickname_taken" };
}

const NAME_ATTEMPTS = 20;

/**
 * The learner's profile; the first time, one with a random free nickname in their language. Null only when every name
 * tried was taken: the next visit tries others.
 */
export async function ensureLearnerProfile(
  profiles: LearnerProfileRepository,
  userId: number,
  lang: string,
  random: () => number,
): Promise<LearnerProfile | null> {
  const existing = await profiles.get(userId);
  if (existing) return existing;
  const monster: Monster = DEFAULT_MONSTER;
  for (const name of randomNicknames(lang, NAME_ATTEMPTS, random)) {
    const check = checkNickname(name);
    if (!check.ok) continue;
    await profiles.create(userId, { nickname: check.nickname, nicknameKey: check.key, monster });
    // Read back: two tabs opened at once both get here, and the first one's name is the learner's.
    const created = await profiles.get(userId);
    if (created) return created;
  }
  return null;
}
