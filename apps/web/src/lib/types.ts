import type { PathMinutes, ShortPlanDays } from "@polyglot/core";
import type { Monster } from "@polyglot/core/learner-profile";
import type { FeatureState, PaidFeatureId } from "@polyglot/core/paid-features";
import type { RewardId } from "@polyglot/core/rewards";
import type { FeedSession } from "@polyglot/core/word-feed";
import type { SnakeSession } from "@polyglot/core/word-snake";
import type { GOAL_LEVELS } from "./learning-langs";

export interface Me {
  id: number;
  username: string | null;
  plan: string;
  /** The plan's name for people, from the same catalog as the plan page. */
  planLabel: string;
  onboarded: boolean;
  interfaceLang: string;
  /** Null for whoever needs no list of first steps. */
  firstSteps?: {
    setupDone: boolean;
    /** Null: not open to this learner, so not listed. The same for the level test. */
    picked: boolean | null;
    levelTested: boolean | null;
    planBegun?: boolean | null;
  } | null;
  /** The account is old enough to be offered the app. */
  installOfferDue?: boolean;
  /** Null until onboarding is done. */
  profile: LearnerProfile | null;
  /** Whether friends may see how this learner is doing. */
  showsProgress: boolean;
  /** People who wait for this learner's yes to be friends. */
  friendRequests: number;
  /** Words friends sent that this learner has not seen. */
  newWords: number;
  /** Friends' reactions to this learner's words, not seen yet. */
  newReactions: number;
  /** Shared dictionaries that wait for this learner's yes. */
  dictionaryInvites: number;
  /** Friends who ask to climb together. */
  climbAsks: number;
  /** Rewards the learner has not been told about. */
  newRewards: RewardId[];
  /** What the shell may offer this learner. */
  features: { progress: boolean; testAccounts?: boolean };
  /** For an admin only: where the admin panel is. */
  adminPanelUrl?: string | null;
  /** Every paid feature, game and activity by id, for this learner. */
  access?: Record<AccessId, FeatureState>;
  /** The start page invites to the level test. */
  offersLevelTest?: boolean;
  /** Studies by the Path or without it; null until they choose. */
  learnsByPath?: boolean | null;
  /** What they want to get better at: ids of the ready topics, or their own words. */
  learningTopics?: string[];
  /** An admin is trying the site as this throwaway learner. */
  testAccount?: boolean;
}

export interface TestAccount {
  id: number;
  plan: string;
  onboarded: boolean;
  createdAt: string;
}

export interface LearnerProfile {
  nickname: string;
  monster: Monster;
}

/** A person the learner shares words with, or will: "incoming" waits for the learner, "outgoing" for the other. */
export interface Friend extends LearnerProfile {
  id: number;
  state: "friend" | "incoming" | "outgoing";
}

/** A friend up close; `progress` is null unless they chose to show it. */
export interface FriendCard {
  /** `joined`: false while the friend has not answered the invitation. */
  dictionaries: { id: number; name: string; icon: string | null; joined: boolean }[];
  progress: { words: number; mature: number; activeDays: number; rewards: RewardId[] } | null;
}

export interface FriendInList extends Friend {
  /** Their words the learner has not seen. */
  newWords: number;
  /** Their reactions to the learner's words, not seen yet. */
  newReactions: number;
}

/** A word sent between friends, already in the reader's own languages. */
export interface HistoryWord {
  id: number;
  mine: boolean;
  original: string;
  sourceLang: string;
  emoji: string | null;
  meanings: { lang: string; text: string }[];
  /** What Save keeps when it is not the word itself: the same meaning in a language the reader learns. */
  savesAs: string | null;
  reaction: string | null;
  saved: boolean;
  createdAt: string;
}

/** Newest first. */
export interface WordHistory {
  friend: Friend;
  words: HistoryWord[];
  more: boolean;
}

/** A saved word, or a card not saved yet by its signed token. */
export type ShareableWord = { entryId: number } | { saveToken: string };

export type AskFriendOutcome = "asked" | "friends" | "already" | "unknown" | "self" | "too_many";

/** The word a link brings, in the languages of whoever looks at it. */
export type LinkWord = Pick<HistoryWord, "original" | "sourceLang" | "emoji" | "meanings">;

/** What a friend's link opens, before and after the learner accepts it. */
export type FriendInviteAnswer =
  | { status: "open" | "own"; inviter: LearnerProfile; word: LinkWord | null; climb: boolean }
  | {
      status: "friends";
      friendId: number;
      inviter: LearnerProfile;
      word: LinkWord | null;
      /** The link calls to climb together. */
      climb: boolean;
      /** Only after the yes: whether they do; false when one of the two has no room left. */
      climbs?: boolean;
    }
  | { status: "expired" };

/** Words looked up in the extension, kept in the account by choice. Newest first. */
export interface ExtensionHistoryPage {
  items: {
    id: number;
    text: string;
    translation: string | null;
    context: string | null;
    url: string | null;
    title: string | null;
    lookedUpAt: string;
  }[];
  more: boolean;
}

/** What a promo code would do, or did, for this learner. */
export type PromoAnswer =
  /** `plan`: the label of a whole plan the code gives; `features` is then what the plan includes. */
  | { status: "open"; plan: string | null; features: string[]; days: number | null }
  | { status: "granted" | "already"; plan: string | null; features: string[]; expiresAt: string | null }
  | { status: "included"; plan: string | null; features: string[] }
  | { status: "has_plan"; plan: string }
  | { status: "unknown" | "expired" | "used_up" };

export interface Language {
  code: string;
  name: string;
  flag: string;
}

export type GoalLevel = (typeof GOAL_LEVELS)[number];

export interface Settings {
  interfaceLang: string;
  nativeLang: string;
  learningLangs: string[];
  /** Learning language → the level to reach. Absent in settings cached before levels came to the web. */
  levels?: Record<string, GoalLevel>;
  interfaceLanguages: string[];
  languages: Language[];
  notifications: NotificationSettings;
}

export type NotificationType = "suggested" | "srs" | "contextual" | "expressions";

export interface NotificationSettings {
  /** False: reminders come through the bot, and this learner has no Telegram. */
  offered: boolean;
  enabled: boolean;
  /** "HH:MM" half-hour slots in the learner's timezone. */
  times: string[];
  type: NotificationType;
  batchSize: number;
  timezone: string;
  context: string | null;
  channel: NotificationChannel;
  /** VAPID key for this device's subscription; null = the server has Web Push off. */
  pushPublicKey: string | null;
  options: { types: NotificationType[]; batchSizes: number[]; maxTimes: number };
}

export type NotificationChannel = "bot" | "web";

export type NotificationPatch = Partial<
  Pick<NotificationSettings, "enabled" | "times" | "type" | "batchSize" | "timezone" | "context" | "channel">
>;

export interface PushSubscriptionBody {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  auto: boolean;
}

/** Which recall aids a review card's hidden-answer side shows (core `CardFrontFields`). */
export interface CardFrontFields {
  synonyms: boolean;
  example: boolean;
  hint: boolean;
}

export interface TemplateFields {
  synonyms: boolean;
  examples: boolean;
  alternatives: boolean;
  equivalentNote: boolean;
  connotationWarning: boolean;
}

export interface TemplateState {
  fields: TemplateFields;
  custom: boolean;
}

export interface PlanOffer {
  name: string;
  label: string;
  /** 0 for Free; null for a plan that is not sold (an internal plan someone is on). */
  priceUsdCents: number | null;
  translationLimit: number | null;
  video: boolean;
  features: string[];
  /** Quick translations a day in the browser extension; null = no plan limit. */
  extensionDaily: number | null;
  current: boolean;
  /** False for the current plan and anything cheaper: buying it would replace a dearer one. */
  buyable: boolean;
}

export type SettleOutcome = "granted" | "already" | "pending" | "failed" | "unknown";

/** The first month for less, until the day onboarding was finished is over. */
export interface WelcomeOffer {
  plan: string;
  label: string;
  firstMonthCents: number;
  fullPriceCents: number;
  endsAt: string;
  features: PaidFeatureId[];
  /** false = the shop cannot charge the card again: the month simply ends. */
  renews: boolean;
}

/** The two short games of onboarding, over the same words. */
export interface FirstWords {
  feed: FeedSession;
  snake: SnakeSession;
}

export interface WelcomeEnding {
  trial: { days: number; words: number; extraDays: number } | null;
  offer: WelcomeOffer | null;
}

export interface PlanInfo {
  current: {
    name: string;
    label: string;
    translationLimit: number | null;
    features: string[];
    periodEnd: string | null;
    trial: boolean;
    /** The card is charged again at `periodEnd`; false = switched off, null = nothing to switch. */
    renews: boolean | null;
  };
  /** Opened for this learner on top of the plan. */
  personal: { features: string[]; limits: Record<string, { count: number }> | null; expiresAt: string | null }[];
  plans: PlanOffer[];
  /** The site sells by card; false = buying happens in the bot via `upgradeUrl`. */
  checkout: boolean;
  offer: WelcomeOffer | null;
  upgradeUrl: string;
}

export type IssueType = "bug" | "suggestion" | "other";
export type IssueArea =
  | "translation"
  | "dictionary"
  | "review"
  | "learning"
  | "notifications"
  | "plan"
  | "account"
  | "other";

export interface IssueReport {
  type: IssueType;
  area: IssueArea;
  description: string;
  /** base64 of the picture, already within the server's size limit. */
  screenshot?: string;
  /** An exercise of a lesson, `en.verb.past-perfect#l2/3`, and the version that was on screen. */
  content?: { ref: string; hash: string };
}

export type SettingsPatch = Partial<Pick<Settings, "interfaceLang" | "nativeLang" | "learningLangs" | "levels">> & {
  timezone?: string;
};

export interface DictionaryItem {
  id: number;
  original: string;
  sourceLang: string;
  emoji: string | null;
  createdAt: string;
  /** Saved once asked on the "Ask" page; shown at the bottom of the card. */
  etymology: string | null;
  etymologyEligible: boolean;
  /** Languages with a voice (never the learner's native one): speakers show only where tapping plays. */
  speakLangs: string[];
  translations: { lang: string; text: string }[];
}

export interface Dictionary {
  id: number;
  name: string;
  icon: string | null;
  isDefault: boolean;
  count: number;
  /** Kept together with friends; only the list of dictionaries tells. */
  shared?: boolean;
}

/** A member on the cover. "member": not a friend of the learner, so there is no profile to open. */
export interface CoverPerson extends LearnerProfile {
  id: number;
  relation: "me" | "friend" | "member";
}

/** Earned by the members of a shared dictionary together; every one of them sees the same. */
export interface TeamCover {
  /** The step reached: 5, 14 or 30. */
  teamDays: number;
  sharedId: number;
  people: CoverPerson[];
}

export interface DictionaryPerson extends LearnerProfile {
  id: number;
  role: "admin" | "member" | "invited";
}

export interface DictionaryPeople {
  /** Whether this learner manages the people. */
  admin: boolean;
  /** Empty while the dictionary is not shared. */
  people: DictionaryPerson[];
  /** Days in a row everybody has added a word; null while there is no friend in it. */
  team: { days: number } | null;
}

/** How the learner's days with a word in a shared dictionary are going, and what they have earned. */
export interface Rewards {
  days: number;
  addedToday: boolean;
  earned: RewardId[];
}

export interface DictionaryInvitation {
  sharedId: number;
  name: string;
  icon: string | null;
  words: number;
  admin: LearnerProfile;
}

export interface DictionaryPage {
  items: DictionaryItem[];
  audio: AudioAccess;
  dictionary: Dictionary;
  cover: TeamCover | null;
  total: number;
  page: number;
  pageSize: number;
}

export interface EntryReviewState {
  dueAt: string | null;
  intervalDays: number;
  reviewCount: number;
  mature: boolean;
}

export interface EntryDetailTarget {
  lang: string;
  text: string;
  expressionType: string | null;
  equivalentNote: string | null;
  usageNote: string | null;
  connotationWarning: string | null;
  synonyms: string[];
  alternatives: string[];
  examples: TranslateExample[];
  review: EntryReviewState;
}

export interface EntryDetail {
  id: number;
  original: string;
  sourceLang: string;
  emoji: string | null;
  createdAt: string;
  translations: { lang: string; text: string }[];
  inputType: "word" | "phrase" | "sentence";
  nativeMeaning: string | null;
  difficulty: "hard" | "normal" | "easy" | null;
  sourceUsage: TranslateResult["sourceUsage"];
  details: EntryDetailTarget[];
  /** The saved word history, once asked; null until then. */
  etymology: string | null;
  etymologyEligible: boolean;
}

export type DictionarySort = "recent" | "alpha";

export type DictionaryType = "word" | "phrase" | "sentence";
export type DictionaryDifficulty = "hard" | "normal" | "easy";
export type DictionaryReview = "due" | "new" | "learned";

/** An empty string means "no filter". */
export interface DictionaryFilterState {
  type: DictionaryType | "";
  difficulty: DictionaryDifficulty | "";
  review: DictionaryReview | "";
}

export interface TranslateExample {
  context: string;
  target: string;
  native: string | null;
}

export interface TranslateTarget {
  lang: string;
  text: string;
  expressionType: string | null;
  equivalentNote: string | null;
  usageNote: string | null;
  connotationWarning: string | null;
  alternatives: string[];
  synonyms: string[];
  examples: TranslateExample[];
}

export interface TranslateSense {
  /** Sent back as the picked sense; never shown. */
  anchor: string;
  /** Per language: an explanation in the first of `langs` (the learner's own), the translation of this sense in the others. */
  labels: Record<string, string>;
}

export interface TranslateSenses {
  /** The card's languages, the word's own first. */
  langs: string[];
  items: TranslateSense[];
}

export interface TranslateResult {
  original: string;
  sourceLang: string;
  targetLangs: string[];
  sentence: boolean;
  emoji: string | null;
  nativeMeaning: string | null;
  unverified: boolean;
  correction: { original: string; corrected: string; explanation: string } | null;
  sourceUsage: {
    headword: string | null;
    explanation: string;
    synonyms: string[];
    examples: TranslateExample[];
  } | null;
  translations: TranslateTarget[];
  /** The word's meanings to pick from, the card's own first; absent on older history and for one-meaning words. */
  senses?: TranslateSenses | null;
  /** Folded parts to fetch when opened: a language, or "source"; absent on older history, which came whole. */
  deferredDetails?: string[];
  savedEntryId: number | null;
  /** Signed card for the Save button; null for a sentence, absent on stored history. */
  saveToken?: string | null;
  // Absent on results saved in history before the card could be explored.
  inputType?: "word" | "phrase" | "sentence";
  context?: string | null;
  etymologyEligible?: boolean;
  /** Paid card actions the plan includes; the server re-checks every one. */
  features?: CardFeatures;
  /** What can be spoken before saving; null for a sentence, absent on stored history. */
  audio?: CardAudio | null;
}

/** One folded part of a card, and the signed card with it on. */
export interface CardDetailsPart {
  part: string;
  sourceUsage: TranslateResult["sourceUsage"];
  translation: TranslateTarget | null;
  saveToken: string;
}

export interface CardFeatures {
  clarification: boolean;
  mentor: boolean;
  etymology: boolean;
}

export interface MentorTurn {
  role: "user" | "assistant";
  content: string;
}

/** "off" = voice-over switched off for everyone; "locked" = not in the learner's plan. */
export type AudioAccess = FeatureState;

export interface CardAudio {
  langs: string[];
  access: AudioAccess;
}

export interface ReviewCard {
  entryId: number;
  /** Not due yet: practised ahead because nothing is due. */
  ahead: boolean;
  /** What the hidden-answer side shows, per the learner's card settings. */
  front: {
    headword: string;
    synonyms: string[];
    example: string | null;
    hint: string | null;
    available: Record<keyof CardFrontFields, boolean>;
  };
  detail: EntryDetail;
  audio: CardAudio;
}

export interface ReviewState {
  card: ReviewCard | null;
  dueCount: number;
  /** The one dictionary being reviewed; null when it is every word. */
  dictionary?: { name: string; icon: string | null } | null;
  /** Only on a rating's answer: the stage that rating lifted the word to. */
  stageUp?: WordStage | null;
}

export type Rating = "again" | "hard" | "good" | "easy";
export type LearnPageName =
  | "learn"
  | "games"
  | "mentor"
  | "rules"
  | "grammar"
  | "expressions"
  | "memes"
  | "pick"
  | "videos"
  | "articles"
  | "talk"
  | "lesson"
  | "mistakes"
  | "snake"
  | "feed"
  | "explain"
  | "run"
  | "lock"
  | "slope"
  | "radio"
  | "kids";
export type PageName =
  | "translate"
  | "dictionary"
  | "review"
  | "progress"
  | "settings"
  | "welcome"
  | "plan"
  | "ask"
  | "extension"
  | "promo"
  | "monster"
  | "friends"
  | "friend"
  | "words"
  | "path"
  | "pathHistory"
  | LearnPageName;

/** A browser whose extension may translate and save for this learner. */
export interface ExtensionConnection {
  id: number;
  browser: string;
  createdAt: string;
  lastUsedAt: string;
}

export type LookupSectionMode = "auto" | "tap" | "off";

/** The extension's card as the learner arranged it: every section once, in their order. */
export interface LookupSections {
  sections: { id: string; mode: LookupSectionMode }[];
  /** Sections their plan does not include. */
  locked: string[];
}

/** A result of the level test, already in the learner's language. */
export interface LevelSummary {
  title: string;
  text: string;
}

/** The levels the test can find, and a learner can say they have. */
export type OwnLevel = Exclude<GoalLevel, "C2">;

export interface PathLanguage {
  lang: string;
  /** `from`: the level reached; null: only starting. */
  level: (LevelSummary & { from: OwnLevel | null }) | null;
  /** The test itself was taken, not only a level named. */
  tested: boolean;
  /** When the test may be taken again; null: now. */
  opensAt: string | null;
  /** Null until the level is known. */
  plan: PathPlan | null;
}

/** Where a friend stands on the climb of one language. */
export interface ClimbPlace {
  lang: string;
  level: GoalLevel;
  stepsDone: number;
  steps: number;
}

export interface Companion extends LearnerProfile {
  id: number;
  /** "asks" waits for this learner, "asked" for the friend. */
  state: "together" | "asks" | "asked";
  /** Null until both have said yes. */
  climb: { places: ClimbPlace[]; studiedToday: boolean } | null;
}

export interface PathTask {
  id: "review" | "words" | "learn" | "practice";
  done: boolean;
  count: number;
  target: number;
}

export interface PathPlan {
  /** Under way today, on this device or another. */
  started?: boolean;
  goal: GoalLevel;
  minutes: PathMinutes;
  /** For every pace: when the goal is reached, and what today asks for. */
  arrivals: { minutes: PathMinutes; at: string; tasks: PathTask[] }[];
  tasks: PathTask[];
  /** The level the skills lead to. */
  level: GoalLevel;
  stages: PathStage[];
  /** The summary of the week; `minutes` is another pace it offers. */
  advice: { text: string; focus: string[]; minutes: PathMinutes | null } | null;
  /** The summary of the month. */
  month: string | null;
  /** The learner's words to themselves, behind the picture of the climb. */
  note: string | null;
  /** The short route under way or just walked to its end; null on the Ascent itself. */
  short: ShortRoute | null;
  /** What it is time to sum up: the page asks for it. */
  summariesDue: ("week" | "month")[];
}

export interface ShortRoute {
  days: ShortPlanDays;
  /** Which day of study today is, from 1. */
  day: number;
  over: boolean;
  /** The skills practised on it. */
  practised: { id: string; title: string }[];
}

export interface PathStage {
  id: string;
  title: string;
  skills: PathSkill[];
}

/** One "I can ...", practised as a scene. */
export interface PathSkill {
  id: string;
  title: string;
  scene: string;
  aims: string[];
  done: boolean;
  game?: SceneGame;
}

/** The riddle of a scene as its board shows it (core `map/game.ts`). `answers`: each one in words. */
export type SceneGame = { how: string; give: string; secrets: number; answers: string[] } & (
  | { kind: "shelf"; things: { color: string; size: string; detail: string; inside: string }[] }
  | { kind: "map"; start: string }
  | { kind: "flat"; rooms: { name: string; spots: string[] }[] }
  | { kind: "week"; days: { short: string; plan: string | null }[] }
  | { kind: "stall"; goods: string[][] }
);

export interface Phrase {
  text: string;
  meaning: string;
}

/** What the other person in a scene said, and what the learner has managed so far. */
export interface SceneTurn {
  reply: string;
  meaning: string;
  /** The learner's own words that did each aim. */
  aims: (string | null)[];
  better: { said: string; say: string } | null;
  hints: Phrase[];
  words: Phrase[];
}

export interface SceneLine {
  role: "user" | "assistant";
  content: string;
  /** Of the other person's line: its translation. */
  meaning?: string;
  /** Of the learner's line: what to say better in it, and the aims it got done, by number. */
  better?: SceneTurn["better"];
  got?: number[];
  /** Not said but done on the board: the number of the answer. */
  answer?: number;
}

/** A scene at its end: the learner's words for each aim, and what is better said another way. */
export interface ScenePlayed {
  said: string[];
  better: { said: string; say: string }[];
  lines: SceneLine[];
}

export type PathHistoryItem =
  | { kind: "level"; lang: string; title: string; text: string }
  | { kind: "repeated" | "learnt" | "saved"; lang: string; words: string[] }
  | {
      kind: "scene";
      lang: string;
      skill: string;
      title: string;
      aims: { aim: string; said: string }[];
      better: ScenePlayed["better"];
      lines: SceneLine[];
    }
  | { kind: "step"; lang: string; skill: string; title: string }
  | { kind: "week" | "month"; lang: string; text: string };

/** What was done on the climb in one month, the newest day first. */
export interface PathHistory {
  month: string;
  /** The month before, if the climb had begun by then. */
  earlier: string | null;
  days: { day: string; items: PathHistoryItem[] }[];
}

export interface PathPatch {
  lang: string;
  /** The level the learner says they have; null: only starting. */
  level?: OwnLevel | null;
  minutes?: PathMinutes;
  skill?: { id: string; done: boolean };
  practicedToday?: boolean;
  /** `skill` was played to its end: what the learner said, for the history. */
  scene?: ScenePlayed;
  /** Set out on the day's plan, or put it away. */
  started?: boolean;
  /** Empty takes it away. */
  note?: string;
  /** Sets out on a short route; null: back to the Ascent itself. */
  short?: ShortPlanDays | null;
}

export interface LevelQuestion {
  id: string;
  /** With `___` for the gap. */
  sentence: string;
  options: string[];
}

export type LevelStep =
  | { status: "ask"; questions: LevelQuestion[] }
  | ({ status: "done" } & LevelSummary)
  | { status: "wait"; until: string };

/** What was done, in three figures. */
export type Progress = { enabled: false } | { enabled: true; known: number; learning: number; activeDays: number };

export type WordStage = "new" | "learning" | "known" | "mature";

export interface LoaderPhrases {
  emoji: string[];
  stages: string[][];
}

export interface ClarificationOption {
  kind: "source_language" | "meaning" | "typo_correction" | "format" | "translate_as_written";
  label: string | null;
  value: string;
  langCode: string | null;
  correctedText: string | null;
}

/** What the server asks before it can translate, and the answers it accepts. */
export interface Clarification {
  message: string;
  sourceLang: string;
  options: ClarificationOption[];
  languages: string[];
}

export interface TranslateAnswer {
  sourceLang?: string;
  asWritten?: boolean;
  context?: string;
  clarify?: boolean;
  negativeConstraints?: Record<string, string[]>;
  addLanguage?: string;
  once?: boolean;
  sense?: string;
  /** Leave the folded parts out; each is fetched when its row is opened. */
  lazyDetails?: boolean;
}

/** The words worth learning on a photo; `text` is exactly as printed there. */
export interface PhotoWordsResult {
  sourceLang: string;
  words: { text: string; translation: string }[];
  canSave: boolean;
}

/** A photo's text in the learner's native language; `box` in fractions of the photo, null when its place is unknown. */
export interface PhotoTranslation {
  sourceLang: string;
  /** Other languages a short sign could be in. */
  otherLangs: string[];
  blocks: PhotoBlock[];
}
export interface PhotoBlock {
  text: string;
  translation: string;
  box: { x: number; y: number; width: number; height: number } | null;
}

/** The word above the translate box; `entryId` once it is in the learner's dictionary. */
export interface WordOfDay {
  id: number;
  lang: string;
  text: string;
  translations: { lang: string; text: string }[];
  meaning: string;
  example: { target: string; native: string };
  entryId: number | null;
  audio: AudioAccess;
}
