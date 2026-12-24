import type { FriendRepository } from "../../ports/friend.repository.js";
import type { LearnerProfile } from "../../ports/learner-profile.repository.js";
import type { SharedDictionaryRepository } from "../../ports/shared-dictionary.repository.js";
import type { VocabularyDictionaryRepository } from "../../ports/vocabulary-dictionary.repository.js";
import { findFriend } from "../friends/service.js";
import { acceptDictionaryName, MAX_DICTIONARY_NAME_LENGTH } from "../vocabulary/dictionary-name.js";

/** The admin included, and invited people too. */
export const MAX_DICTIONARY_PEOPLE = 10;
export const MAX_SHARED_DICTIONARIES = 10;

export interface DictionaryPeopleDeps {
  sharedDictionaryRepository: SharedDictionaryRepository;
  vocabularyDictionaryRepository: VocabularyDictionaryRepository;
  friendRepository: FriendRepository;
}

export interface DictionaryPerson extends LearnerProfile {
  id: number;
  /** The admin is the one who has been in it longest, so there is always exactly one. */
  role: "admin" | "member" | "invited";
}

export interface DictionaryPeople {
  /** Whether this learner manages the people. Nobody else is in a dictionary that is not shared yet. */
  admin: boolean;
  people: DictionaryPerson[];
}

export async function dictionaryPeople(
  deps: DictionaryPeopleDeps,
  userId: number,
  dictionaryId: number,
): Promise<DictionaryPeople | null> {
  if (!(await deps.vocabularyDictionaryRepository.findOwnedById(userId, dictionaryId))) return null;
  const sharedId = await deps.sharedDictionaryRepository.findByDictionary(dictionaryId);
  if (sharedId === null) return { admin: true, people: [] };
  const people = await deps.sharedDictionaryRepository.people(sharedId);
  return {
    admin: people[0]?.userId === userId,
    people: people.map(({ userId: id, nickname, monster, dictionaryId: own }, index) => ({
      id,
      nickname,
      monster,
      role: own === null ? "invited" : index === 0 ? "admin" : "member",
    })),
  };
}

export type InviteToDictionaryOutcome = "invited" | "not_found" | "full" | "too_many";

/** The first invitation is what makes a dictionary shared. The default one holds every word, so it stays private. */
export async function inviteToDictionary(
  deps: DictionaryPeopleDeps,
  userId: number,
  dictionaryId: number,
  friendId: number,
): Promise<InviteToDictionaryOutcome> {
  const dictionary = await deps.vocabularyDictionaryRepository.findOwnedById(userId, dictionaryId);
  const state = await dictionaryPeople(deps, userId, dictionaryId);
  if (!dictionary || dictionary.isDefault || !state?.admin) return "not_found";
  if (!(await findFriend(deps, userId, friendId))) return "not_found";
  const shared = deps.sharedDictionaryRepository;
  if (state.people.length === 0 && (await shared.dictionariesOf(userId)).size >= MAX_SHARED_DICTIONARIES) {
    return "too_many";
  }
  const sharedId = await shared.start(userId, dictionaryId);
  return (await shared.invite(sharedId, friendId, MAX_DICTIONARY_PEOPLE)) ? "invited" : "full";
}

export type CreateSharedOutcome =
  | { status: "created"; dictionaryId: number }
  | { status: "invalid_name" | Exclude<InviteToDictionaryOutcome, "invited"> };

/** A new dictionary with this friend invited. When the invitation fails, no empty dictionary is left behind. */
export async function createSharedDictionary(
  deps: DictionaryPeopleDeps,
  userId: number,
  friendId: number,
  name: string,
  icon: string | null,
): Promise<CreateSharedOutcome> {
  const own = deps.vocabularyDictionaryRepository;
  const accepted = acceptDictionaryName(own.normalizeName(name), await own.listByUser(userId));
  if (!accepted) return { status: "invalid_name" };
  const { id: dictionaryId } = await own.create(userId, accepted, icon);
  let invited = false;
  try {
    const outcome = await inviteToDictionary(deps, userId, dictionaryId, friendId);
    invited = outcome === "invited";
    return outcome === "invited" ? { status: "created", dictionaryId } : { status: outcome };
  } finally {
    if (!invited) await own.delete(userId, dictionaryId);
  }
}

/** The admin takes a person out, or an invitation back. Leaving oneself is deleting one's own dictionary. */
export async function removeFromDictionary(
  deps: DictionaryPeopleDeps,
  userId: number,
  dictionaryId: number,
  personId: number,
): Promise<boolean> {
  const state = await dictionaryPeople(deps, userId, dictionaryId);
  const sharedId = await deps.sharedDictionaryRepository.findByDictionary(dictionaryId);
  if (!state?.admin || sharedId === null || personId === userId) return false;
  await deps.sharedDictionaryRepository.removePerson(sharedId, personId);
  return true;
}

/** The admin's name for it, with a number when the learner already has a dictionary called so. */
export function freeDictionaryName(name: string, dictionaries: readonly { id: number; name: string }[]): string {
  for (let copy = 1; ; copy++) {
    const suffix = copy === 1 ? "" : ` ${copy}`;
    const free = acceptDictionaryName(
      name.slice(0, MAX_DICTIONARY_NAME_LENGTH - suffix.length).trimEnd() + suffix,
      dictionaries,
    );
    if (free) return free;
  }
}

export type JoinOutcome = { status: "joined"; dictionaryId: number } | { status: "gone" } | { status: "too_many" };

export async function joinDictionary(
  deps: DictionaryPeopleDeps,
  userId: number,
  sharedId: number,
): Promise<JoinOutcome> {
  const { sharedDictionaryRepository: shared, vocabularyDictionaryRepository: own } = deps;
  const invitation = (await shared.invitations(userId)).find((one) => one.sharedId === sharedId);
  if (!invitation) return { status: "gone" };
  if ((await shared.dictionariesOf(userId)).size >= MAX_SHARED_DICTIONARIES) return { status: "too_many" };
  const name = freeDictionaryName(invitation.name, await own.listByUser(userId));
  const { id: dictionaryId } = await own.create(userId, name, invitation.icon);
  if (await shared.join(sharedId, userId, dictionaryId)) return { status: "joined", dictionaryId };
  // Taken back in the meantime: no empty dictionary is left behind.
  await own.delete(userId, dictionaryId);
  return { status: "gone" };
}
