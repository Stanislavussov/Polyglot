import { normalizeWord } from "./normalize.js";
import type { CefrLevel, PickedItemType } from "./types.js";

/** A word written ahead: the model only puts it into the learner's language and never adds a claim of its own. */
export interface CuratedWord {
  /** Dictionary form, in the language being learned. */
  word: string;
  emoji: string;
  type: PickedItemType;
  level: CefrLevel;
  /** In English, for the translator: which meaning is taught. */
  meaning: string;
  /** A sentence in the language being learned. */
  example: string;
  /** In English: what the learner is told about the word. */
  fact: string;
}

// Checked on 2026-12-25 against Wiktionary, Merriam-Webster and Wikipedia. Asked for such histories, the model gave the
// salary paid in salt as a fact, so a new word here needs a dictionary behind it, and a doubt is said aloud.
const DARK_PAST_EN: readonly CuratedWord[] = [
  {
    word: "deadline",
    emoji: "⏰",
    type: "word",
    level: "A2",
    meaning: "the latest time by which something must be finished",
    example: "The deadline for the report is Friday.",
    fact: "In prison camps of the American Civil War, the dead line was a boundary: a prisoner who crossed it was shot. How the word came to mean a due date is not proven, but the prison sense is the older one.",
  },
  {
    word: "nightmare",
    emoji: "😱",
    type: "word",
    level: "A2",
    meaning: "a frightening dream",
    example: "I had a nightmare about my old school.",
    fact: "The mare here is not a horse. In Old English it was an evil spirit believed to sit on a sleeper's chest and suffocate them.",
  },
  {
    word: "quarantine",
    emoji: "🚢",
    type: "word",
    level: "B1",
    meaning: "a period of being kept apart to stop a disease spreading",
    example: "The dog spent two weeks in quarantine.",
    fact: "From the Italian for forty: in the plague years Venice kept arriving ships waiting for forty days before anyone could come ashore.",
  },
  {
    word: "mortgage",
    emoji: "🏠",
    type: "word",
    level: "B1",
    meaning: "a loan for buying a home",
    example: "We'll be paying the mortgage for twenty years.",
    fact: "In Old French it is literally a dead pledge: mort means dead, and gage means pledge.",
  },
  {
    word: "toxic",
    emoji: "☠️",
    type: "word",
    level: "B1",
    meaning: "poisonous; also, harmful to be around",
    example: "She finally left a toxic relationship.",
    fact: "From the Greek word for a bow: it first named the poison that was put on arrows.",
  },
  {
    word: "slogan",
    emoji: "📣",
    type: "word",
    level: "B1",
    meaning: "a short phrase used in advertising or politics",
    example: "The company changed its slogan again.",
    fact: "From Scottish Gaelic for the cry of an army: a slogan was what warriors shouted as they went into battle.",
  },
  {
    word: "blackmail",
    emoji: "✉️",
    type: "word",
    level: "B2",
    meaning: "demanding money by threatening to reveal a secret",
    example: "He tried to blackmail his boss with old photos.",
    fact: "This mail has nothing to do with letters: it is an old word for a payment. People on the border of England and Scotland paid it to raiders so as not to be robbed.",
  },
  {
    word: "excruciating",
    emoji: "😖",
    type: "word",
    level: "C1",
    meaning: "extremely painful",
    example: "The pain in my back was excruciating.",
    fact: "It has the Latin word for a cross inside: the verb behind it meant to torment, as on a cross.",
  },
  {
    word: "robot",
    emoji: "🤖",
    type: "word",
    level: "A2",
    meaning: "a machine that does work by itself",
    example: "A robot cleans our floors every morning.",
    fact: "From Czech robota, forced labour. Karel Čapek used it in a 1920 play for artificial workers; his brother Josef suggested the word.",
  },
  {
    word: "travel",
    emoji: "🧳",
    type: "word",
    level: "A1",
    meaning: "to go from one place to another",
    example: "I love to travel by train.",
    fact: "It is the same word as travail, painful toil. Its most likely root is the Latin name of an instrument of torture made of three stakes.",
  },
  {
    word: "disaster",
    emoji: "🌠",
    type: "word",
    level: "B1",
    meaning: "a terrible event; a complete failure",
    example: "The dinner was a complete disaster.",
    fact: "Literally a bad star: people blamed misfortune on the position of the stars.",
  },
  {
    word: "poison",
    emoji: "🧪",
    type: "word",
    level: "B1",
    meaning: "a substance that can kill",
    example: "Some of these mushrooms contain poison.",
    fact: "In Latin it was simply a drink, and it is a twin of the word potion. Only later did the drink become a deadly one.",
  },
  {
    word: "bonfire",
    emoji: "🔥",
    type: "word",
    level: "B1",
    meaning: "a large outdoor fire",
    example: "We sat around the bonfire and sang until midnight.",
    fact: "It began as bone fire: in Middle English it named a fire in which bones were burnt.",
  },
  {
    word: "loophole",
    emoji: "🕳️",
    type: "word",
    level: "B2",
    meaning: "a gap in a law that lets people avoid it",
    example: "Rich companies always find a loophole in the tax law.",
    fact: "It was a narrow slit in a castle wall, through which defenders shot at the enemy while staying under cover.",
  },
  {
    word: "scapegoat",
    emoji: "🐐",
    type: "word",
    level: "B2",
    meaning: "someone blamed for what others did",
    example: "They made the new guy the scapegoat for the whole mess.",
    fact: "William Tyndale coined it in 1530 for his Bible translation: a goat was sent away into the wilderness carrying the sins of the people.",
  },
  {
    word: "run the gauntlet",
    emoji: "🏃",
    type: "idiom",
    level: "C1",
    meaning: "to go through a crowd of critics or attackers",
    example: "The minister had to run the gauntlet of angry reporters.",
    fact: "It has nothing to do with gloves. It was a military punishment, named from Swedish: the culprit ran between two rows of men who beat him.",
  },
  {
    word: "arena",
    emoji: "🏟️",
    type: "word",
    level: "B1",
    meaning: "a large place for sports and concerts",
    example: "The band is playing at the new arena tonight.",
    fact: "In Latin it means sand: the sand that covered the floor where gladiators fought.",
  },
  {
    word: "hysterical",
    emoji: "🤣",
    type: "word",
    level: "B2",
    meaning: "out of control with emotion; also, very funny",
    example: "He got hysterical when he saw the bill.",
    fact: "From the Greek word for the womb: ancient doctors blamed women's strong emotions on it.",
  },
  {
    word: "sinister",
    emoji: "🌑",
    type: "word",
    level: "B2",
    meaning: "seeming evil or dangerous",
    example: "There was something sinister about his smile.",
    fact: "In Latin it just meant left, on the left hand. The left side was held to be unlucky.",
  },
  {
    word: "bedlam",
    emoji: "🌪️",
    type: "word",
    level: "C1",
    meaning: "a scene of noise and chaos",
    example: "It was bedlam in the shop on the first day of the sale.",
    fact: "It is the nickname of Bethlem, a London hospital for the mentally ill founded in 1247.",
  },
  {
    word: "berserk",
    emoji: "🐻",
    type: "word",
    level: "C1",
    meaning: "wild with anger",
    example: "My dad went berserk when he saw the car.",
    fact: "From Old Norse: berserkers were warriors who fought in a frenzy, and the name probably meant a bear's skin worn as a shirt.",
  },
  {
    word: "havoc",
    emoji: "💥",
    type: "word",
    level: "C1",
    meaning: "great damage and confusion",
    example: "The storm caused havoc on the roads.",
    fact: "It was a signal to soldiers: at the cry of havoc they were free to plunder.",
  },
  {
    word: "ostracize",
    emoji: "🏺",
    type: "word",
    level: "C1",
    meaning: "to shut someone out of a group",
    example: "Her classmates ostracized her after the argument.",
    fact: "In ancient Greece citizens voted to banish a person by scratching the name on a piece of broken pottery, an ostrakon.",
  },
  {
    word: "decimate",
    emoji: "⚔️",
    type: "word",
    level: "C1",
    meaning: "to destroy a large part of something",
    example: "The disease decimated the bee population.",
    fact: "In the Roman army it meant killing every tenth man of a unit as a punishment.",
  },
];

const CURATED: Readonly<Record<string, Readonly<Record<string, readonly CuratedWord[]>>>> = {
  "dark-past": { en: DARK_PAST_EN },
};

/** The topic's written-ahead words the learner has not seen, or null when the model picks the words itself. */
export function nextCuratedWords(
  slug: string,
  langCode: string,
  knownWords: readonly string[],
  count: number,
): CuratedWord[] | null {
  const words = CURATED[slug]?.[langCode];
  if (!words) return null;
  const known = new Set(knownWords.map(normalizeWord));
  return words.filter((entry) => !known.has(normalizeWord(entry.word))).slice(0, count);
}
