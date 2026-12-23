import { logger } from "../../logger.js";
import type { SharedDictionaryRepository, SharedDictionaryWord } from "../../ports/shared-dictionary.repository.js";
import { dictionaryWordFor, missingLanguages, type ReaderLanguages, wordOfEntry } from "../shared-words/for-learner.js";
import { readerLanguages } from "../shared-words/service.js";
import { type TranslateSharedWordDeps, translateSharedWord } from "../shared-words/translate.js";
import {
  completeReadyEntry,
  keepReadyEntry,
  type ReadyEntry,
  type SaveReadyEntryDeps,
} from "../vocabulary/save-ready-entry.js";

/** Every word costs one AI card per member, so a dictionary cannot grow without end. */
export const MAX_SHARED_WORDS = 500;
const DELIVERED_AT_ONCE = 5;

export type SharedDictionaryWordsDeps = SaveReadyEntryDeps &
  TranslateSharedWordDeps & { sharedDictionaryRepository: SharedDictionaryRepository };

/** False when some words did not fit and stay with the person who added them. */
async function publish(deps: SharedDictionaryWordsDeps, sharedId: number): Promise<boolean> {
  const shared = deps.sharedDictionaryRepository;
  for (const { userId, entryId } of await shared.unpublished(sharedId)) {
    const entry = await deps.vocabularyRepository.findById(entryId);
    const word = entry && wordOfEntry(entry, deps.languageCache);
    if (word && !(await shared.publish(sharedId, userId, entryId, word, MAX_SHARED_WORDS))) return false;
  }
  return true;
}

interface NewEntry {
  entryId: number;
  entry: ReadyEntry;
}

/** The word as this member's own entry; null when it was theirs already, or no translation is there yet. */
async function deliver(
  deps: SharedDictionaryWordsDeps,
  member: { userId: number; dictionaryId: number },
  reader: ReaderLanguages,
  word: SharedDictionaryWord,
): Promise<NewEntry | null> {
  const added = await translateSharedWord(deps, word, missingLanguages(word, reader), member.userId);
  const translations = [...word.translations, ...added];
  if (added.length > 0) await deps.sharedDictionaryRepository.setTranslations(word.id, translations);
  const kept = dictionaryWordFor({ ...word, translations }, reader);
  if (!kept) return null;
  const { text, lang } = kept;
  const entry = {
    userId: member.userId,
    text,
    lang,
    inputType: word.inputType,
    emoji: word.emoji,
    translations: kept.translations,
  };
  const saved = await keepReadyEntry(deps, entry);
  if (!saved) return null;
  // They may have removed this very word from their own words before.
  await deps.vocabularyRepository.restore(saved.entryId, member.userId);
  await deps.sharedDictionaryRepository.deliver(word.id, member.userId, member.dictionaryId, saved.entryId);
  return saved.created ? { entryId: saved.entryId, entry } : null;
}

async function deliverAll(deps: SharedDictionaryWordsDeps, sharedId: number): Promise<NewEntry[]> {
  const created: NewEntry[] = [];
  for (const { userId, dictionaryId } of await deps.sharedDictionaryRepository.people(sharedId)) {
    if (dictionaryId === null) continue;
    const words = await deps.sharedDictionaryRepository.undelivered(sharedId, userId);
    if (words.length === 0) continue;
    const reader = await readerLanguages(deps.userRepository, userId);
    for (let start = 0; start < words.length; start += DELIVERED_AT_ONCE) {
      const batch = words.slice(start, start + DELIVERED_AT_ONCE);
      const results = await Promise.all(
        batch.map((word) =>
          // One word that fails waits for the next time; the others still arrive.
          deliver(deps, { userId, dictionaryId }, reader, word).catch((error: unknown) => {
            logger.warn({ sharedId, wordId: word.id, error: String(error) }, "Shared word was not delivered");
            return null;
          }),
        ),
      );
      created.push(...results.filter((result) => result !== null));
    }
  }
  return created;
}

const deliveries = new Map<number, Promise<void>>();

/** One delivery per dictionary at a time: two at once would translate and save the same word twice. */
function queueDelivery(deps: SharedDictionaryWordsDeps, sharedId: number): Promise<void> {
  const before = deliveries.get(sharedId) ?? Promise.resolve();
  const created = before.then(() => deliverAll(deps, sharedId));
  const settled = created.then(
    () => undefined,
    () => undefined,
  );
  deliveries.set(sharedId, settled);
  void settled.then(() => {
    if (deliveries.get(sharedId) === settled) deliveries.delete(sharedId);
  });
  // Full cards one by one and outside the queue: joining a long list must not hold up the next word, or flood the AI.
  return created.then(async (entries) => {
    for (const { entryId, entry } of entries) await completeReadyEntry(deps, entryId, entry);
  });
}

export interface SharedSync {
  /** The dictionary is full: the newest words are only in the learner's own dictionary. */
  full: boolean;
  /** The other members get the words after this has answered. */
  delivered: Promise<void>;
}

/** After words were put into a dictionary, or when it is opened: nothing to do (null) unless it is shared. */
export async function syncSharedDictionary(
  deps: SharedDictionaryWordsDeps,
  dictionaryId: number,
): Promise<SharedSync | null> {
  const sharedId = await deps.sharedDictionaryRepository.findByDictionary(dictionaryId);
  if (sharedId === null) return null;
  const all = await publish(deps, sharedId);
  return { full: !all, delivered: queueDelivery(deps, sharedId) };
}

/**
 * After a learner took a word out of a dictionary. The admin takes it out for everybody; another member only for
 * themselves. Everyone keeps it among their own words, with their review progress.
 */
export async function wordLeftDictionary(
  deps: { sharedDictionaryRepository: SharedDictionaryRepository },
  userId: number,
  dictionaryId: number,
  entryId: number,
): Promise<void> {
  const shared = deps.sharedDictionaryRepository;
  const sharedId = await shared.findByDictionary(dictionaryId);
  if (sharedId === null) return;
  const [admin] = await shared.people(sharedId);
  if (admin?.userId === userId) await shared.removeWord(sharedId, userId, entryId);
}
