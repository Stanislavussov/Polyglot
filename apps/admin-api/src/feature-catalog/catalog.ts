import type { AI_CALL_WEIGHTS, FeatureKey, ProductFeature, SignInSwitch } from "@polyglot/core";
import { RUN_LEVELS, RUN_TOPICS, type RunTopic } from "@polyglot/core/run-phrases";
import { PAIR_KINDS, PAIR_LEVELS, type PairKind } from "@polyglot/core/slope-pairs";

/** The numbers a plan sets for one feature alone. Each is read where the product itself reads it. */
export type LimitId =
  | "translations"
  | "videos"
  | "mentor"
  | "grammar"
  | "extension"
  | "photo"
  | "photoTranslate"
  | "explain"
  | "memes"
  | "talk"
  | "lessons";

/** What decides who may use it, on top of its group (`feature_groups`). `key`: the plan has to include it. `pool`: paid from the day's shared credits. */
export interface Gate {
  key?: FeatureKey;
  limit?: LimitId;
  pool?: keyof typeof AI_CALL_WEIGHTS;
  adminOnly?: true;
}

export interface CatalogItem {
  name: string;
  /** The name it is counted under on the Features page. */
  feature?: ProductFeature;
  /** A way to sign in: only on or off, as nobody is known before they are in. */
  signIn?: SignInSwitch;
  about?: string;
  /** Absent: no number and no key, so its group alone decides, or it is free for everyone. */
  gate?: Gate;
  /** Ways to use it that come with it. */
  modes?: readonly string[];
  /** Pieces of it with a gate of their own. */
  parts?: readonly CatalogItem[];
}

export interface CatalogSection {
  category: string;
  name: string;
  items: readonly CatalogItem[];
}

const RUN_TOPIC_NAMES: Record<RunTopic, string> = {
  sentence: "Word in a sentence",
  phrasal: "Phrasal verbs",
  irregular: "Irregular verbs",
  collocation: "Collocations",
  preposition: "Prepositions",
  idiom: "Idioms",
  confusing: "Easily confused words",
  grammar: "Grammar",
};
const PAIR_KIND_NAMES: Record<PairKind, string> = { phrasal: "Phrasal verbs", collocation: "Collocations" };
const ENGLISH_ONLY = "Shown to those who learn English";
const levels = (names: readonly string[]) => names.map((name) => `Level ${name}`);

/** Everything a person can do, in the order of the admin's list. Who gets it is worked out from the plans, not written here. */
export const FEATURE_CATALOG: readonly CatalogSection[] = [
  {
    category: "Translation and dictionary",
    name: "Translation",
    items: [
      {
        name: "Translation card",
        feature: "translation",
        about: "The same number is the day's shared credits",
        gate: { limit: "translations" },
      },
      {
        name: "Clarify, other meaning",
        feature: "clarification",
        about: "Translate again with a hint, or in another sense",
        gate: { key: "clarification" },
      },
      { name: "Etymology", feature: "etymology", about: "Where the word comes from", gate: { key: "etymology" } },
      {
        name: "Word audio",
        feature: "pronunciation",
        gate: { key: "pronunciation" },
        modes: [
          "Translation card",
          "Dictionary",
          "Review",
          "Word of the day",
          "Word picks",
          "Word snake",
          "Expressions",
          "Extension",
        ],
      },
      {
        name: "Voice input",
        feature: "voiceInput",
        gate: { key: "voiceInput" },
        modes: ["Translation", "Mentor", "Grammar check", "Explain it to the monster"],
      },
      { name: "Words from a photo", feature: "photo", gate: { limit: "photo" } },
      {
        name: "Photo translation",
        feature: "photoTranslate",
        about: "The whole text, translated on the photo itself. Its number is never shown to people",
        gate: { key: "photoTranslate", limit: "photoTranslate" },
      },
      { name: "Card template", feature: "cardTemplate", about: "What a card shows, and in which order" },
    ],
  },
  {
    category: "Translation and dictionary",
    name: "Dictionary",
    items: [
      { name: "Own dictionaries", feature: "dictionary" },
      { name: "Translate while adding a word (bot)", gate: { pool: "dictionaryTranslate" } },
      { name: "Shared dictionaries", feature: "sharedDictionaries" },
      {
        name: "Word packs",
        feature: "wordPacks",
        about: "Publishing a dictionary for others",
        gate: { adminOnly: true },
      },
    ],
  },
  {
    category: "Translation and dictionary",
    name: "Browser extension",
    items: [
      {
        name: "Quick translation on a page",
        feature: "extension",
        about: "Words added from a photo are translated from the same number. More can be opened for one person",
        gate: { limit: "extension" },
        modes: ["Translation", "Meaning", "About the word", "Synonyms", "Examples", "Usage"],
      },
    ],
  },
  {
    category: "Games",
    name: "Word games",
    items: [
      { name: "Word snake", feature: "snake", modes: ["Own words", "New words", "Phrases and phrasal verbs"] },
      { name: "Feed the monster", feature: "feed", modes: ["One language", "All languages mixed", "No hurry"] },
      {
        name: "Explain it to the monster",
        feature: "explain",
        gate: { limit: "explain" },
        parts: [{ name: "Describe by voice", gate: { key: "voiceInput", limit: "explain" } }],
      },
      { name: "Crack the code", feature: "lock", modes: ["Easy", "Medium", "Hard"] },
    ],
  },
  {
    category: "Games",
    name: "English games",
    items: [
      {
        name: "Run by the phrase",
        feature: "run",
        about: ENGLISH_ONLY,
        modes: [...RUN_TOPICS.map((topic) => RUN_TOPIC_NAMES[topic]), ...levels(RUN_LEVELS)],
      },
      {
        name: "Word slope",
        feature: "slope",
        about: ENGLISH_ONLY,
        modes: [...PAIR_KINDS.map((kind) => PAIR_KIND_NAMES[kind]), ...levels(PAIR_LEVELS)],
      },
      {
        name: "Radio intercept",
        feature: "radio",
        about: ENGLISH_ONLY,
        modes: ["With sound", "Without sound", ...levels(RUN_LEVELS)],
      },
    ],
  },
  {
    category: "Games",
    name: "For children",
    items: [
      {
        name: "Kids mode",
        feature: "kids",
        about: "English from the first words, harder step by step",
        modes: [
          "Level 1: pictures",
          "Level 2: written words",
          "Level 3: spelling",
          "Find",
          "Pairs",
          "Build a sentence",
          "Put in order",
        ],
      },
    ],
  },
  {
    category: "Activities",
    name: "Find new words",
    items: [
      { name: "Word picks", feature: "pick", about: "Words on a chosen topic", gate: { pool: "wordPick" } },
      { name: "Expressions", feature: "expressions", about: "Idioms and sayings", gate: { pool: "expression" } },
      {
        name: "Words from videos",
        feature: "videos",
        about: "Whoever has no videos in the plan may try one starter video",
        gate: { limit: "videos" },
        modes: ["YouTube link", "Popular creators", "Search"],
      },
      { name: "Words from articles", feature: "articles", gate: { pool: "article" } },
    ],
  },
  {
    category: "Activities",
    name: "Practise",
    items: [
      { name: "Review (cards)", feature: "cards", modes: ["Due words", "Ahead of time", "Card front settings"] },
      { name: "Grammar lessons", feature: "rules", about: "Topics with a rule and exercises, English first" },
      { name: "Grammar check", feature: "grammar", gate: { limit: "grammar" } },
      { name: "My mistakes", feature: "mistakes" },
      {
        name: "English in memes",
        feature: "memes",
        about: "Real memes to describe in English",
        gate: { limit: "memes" },
        parts: [{ name: "Describe a meme by voice", gate: { key: "voiceInput", limit: "memes" } }],
      },
      { name: "Path", feature: "path", about: "The level test for now", modes: ["Level test"] },
    ],
  },
  {
    category: "Activities",
    name: "Mentor and lessons",
    items: [
      {
        name: "Mentor",
        feature: "mentor",
        gate: { key: "mentor", limit: "mentor" },
        modes: ["Chat with topics", "Question about a word", "Reply to a card (bot)"],
      },
      {
        name: "Lesson with a teacher",
        feature: "lesson",
        about: "Records a lesson and reviews it",
        gate: { limit: "lessons" },
        modes: ["Browser tab", "App on the computer", "Another device"],
      },
      {
        name: "Conversation with the tutor",
        feature: "talk",
        about: "Live voice talk, minutes. In no menu: opens by its address",
        gate: { limit: "talk" },
      },
    ],
  },
  {
    category: "Every day and friends",
    name: "Every day",
    items: [
      { name: "Word of the day", feature: "wordOfDay" },
      {
        name: "Notifications",
        feature: "notifications",
        modes: ["Suggested words", "Words to review", "Words in context", "Expressions"],
      },
      { name: "Progress, goals and rewards", feature: "progress" },
    ],
  },
  {
    category: "Every day and friends",
    name: "Friends",
    items: [{ name: "Friends", feature: "friends", modes: ["Invitations", "Sending words", "Friend's dictionary"] }],
  },
  {
    category: "Account",
    name: "Signing in (website)",
    items: [
      { name: "Telegram", about: "Always on, so that nobody is left without a way in" },
      { name: "Google", signIn: "google" },
      { name: "Face ID, fingerprint or PIN", signIn: "passkey", about: "Passkeys" },
    ],
  },
];
