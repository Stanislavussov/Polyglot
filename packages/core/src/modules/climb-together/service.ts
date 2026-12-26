import type { ClimbCompanionRepository, ClimbConsent } from "../../ports/climb-companion.repository.js";
import type { LearnerProfile } from "../../ports/learner-profile.repository.js";
import type { LearningPathRepository } from "../../ports/learning-path.repository.js";
import type { PlacementRepository } from "../../ports/placement.repository.js";
import type { ProgressRepository } from "../../ports/progress.repository.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { CefrLevel } from "../../shared/cefr.js";
import { type Friend, type FriendsDeps, listFriends } from "../friends/service.js";
import { nextLevel } from "../learning-path/learning-path.js";
import { doneSkills, pathStages } from "../learning-path/map/map.js";
import { localDayBounds } from "../momentum/momentum.math.js";
import { learningDays, safeTimezone } from "../momentum/progress-goals.js";

/** More would crowd the picture, and each one costs a look at their plan. */
export const MAX_COMPANIONS = 5;

/** Where a learner stands on the climb of one language. */
export interface ClimbPlace {
  lang: string;
  level: CefrLevel;
  stepsDone: number;
  steps: number;
}

/** "asks" waits for this learner, "asked" for the friend. */
export type CompanionState = "together" | "asks" | "asked";

export interface Companion extends LearnerProfile {
  id: number;
  state: CompanionState;
  /** Seen only by those who go together; no places: nothing begun yet. */
  climb: { places: ClimbPlace[]; studiedToday: boolean } | null;
}

export type ClimbOutcome = "asked" | "together" | "unknown" | "full";

export interface ClimbDeps extends FriendsDeps {
  climbCompanionRepository: ClimbCompanionRepository;
}

export interface CompanionDeps extends ClimbDeps {
  placementRepository: Pick<PlacementRepository, "latest">;
  learningPathRepository: Pick<LearningPathRepository, "list">;
  progressRepository: Pick<ProgressRepository, "listActivityEvents">;
  userRepository: Pick<UserRepository, "getSettings">;
}

/** What this learner sees of it. A friend's no is not announced: it looks like no answer yet. */
export function companionState({ mine, theirs }: Pick<ClimbConsent, "mine" | "theirs">): CompanionState | null {
  if (mine) return theirs ? "together" : "asked";
  return theirs && mine === null ? "asks" : null;
}

async function friendsWithConsent(deps: ClimbDeps, userId: number) {
  const [friends, consents] = await Promise.all([
    listFriends(deps.friendRepository, userId),
    deps.climbCompanionRepository.list(userId),
  ]);
  return friends
    .filter(({ state }) => state === "friend")
    .map((friend) => ({
      friend,
      consent: consents.find(({ friendId }) => friendId === friend.id) ?? { mine: null, theirs: null },
    }));
}

async function climbOf(deps: CompanionDeps, userId: number, now: Date): Promise<NonNullable<Companion["climb"]>> {
  const settings = await deps.userRepository.getSettings(userId);
  const timezone = safeTimezone(settings?.timezone);
  const [results, states, events] = await Promise.all([
    deps.placementRepository.latest(userId),
    deps.learningPathRepository.list(userId),
    deps.progressRepository.listActivityEvents(userId, localDayBounds(timezone, now).start, now),
  ]);
  const learnt = settings?.learningLangs ?? [];
  const places = results
    .filter(({ lang }) => learnt.includes(lang))
    .map((result): ClimbPlace => {
      const level = nextLevel(result);
      const done = doneSkills(states.find(({ lang }) => lang === result.lang)?.steps ?? []);
      const skills = pathStages(level).flatMap((stage) => stage.skills);
      return {
        lang: result.lang,
        level,
        stepsDone: skills.filter(({ id }) => done.has(id)).length,
        steps: skills.length,
      };
    });
  return { places, studiedToday: learningDays(events, timezone) > 0 };
}

export async function listCompanions(deps: CompanionDeps, userId: number, now: Date): Promise<Companion[]> {
  const known = (await friendsWithConsent(deps, userId)).flatMap(({ friend, consent }) => {
    const state = companionState(consent);
    return state ? [{ friend, state }] : [];
  });
  return Promise.all(
    known.map(async ({ friend: { id, nickname, monster }, state }) => ({
      id,
      nickname,
      monster,
      state,
      climb: state === "together" ? await climbOf(deps, id, now) : null,
    })),
  );
}

/** Friends who may still be asked: nothing is said between the two, or this learner said no before. */
export async function friendsToAsk(deps: ClimbDeps, userId: number): Promise<Friend[]> {
  const all = await friendsWithConsent(deps, userId);
  return all.flatMap(({ friend, consent }) => (companionState(consent) ? [] : [friend]));
}

/** The learner's yes: it asks the friend, or answers one who has asked. */
export async function climbWith(deps: ClimbDeps, userId: number, friendId: number): Promise<ClimbOutcome> {
  const all = await friendsWithConsent(deps, userId);
  const found = all.find(({ friend }) => friend.id === friendId);
  if (!found) return "unknown";
  if (!found.consent.mine) {
    if (all.filter(({ consent }) => consent.mine).length >= MAX_COMPANIONS) return "full";
    await deps.climbCompanionRepository.answer(userId, friendId, true);
  }
  return found.consent.theirs ? "together" : "asked";
}

/** Only to a friend who asks. Nobody is told. */
export async function declineClimb(deps: ClimbDeps, userId: number, friendId: number): Promise<void> {
  const found = (await friendsWithConsent(deps, userId)).find(({ friend }) => friend.id === friendId);
  if (found && companionState(found.consent) === "asks") {
    await deps.climbCompanionRepository.answer(userId, friendId, false);
  }
}

/** By a link both have said yes: one by making it, the other by taking it. */
export async function climbByLink(deps: ClimbDeps, userId: number, inviterId: number): Promise<ClimbOutcome> {
  const theirs = await climbWith(deps, inviterId, userId);
  if (theirs === "full" || theirs === "unknown") return theirs;
  return climbWith(deps, userId, inviterId);
}
