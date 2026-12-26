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
  /** The name it is counted under on the Feature use page. */
  feature?: ProductFeature;
  /** A way to sign in: only on or off, as nobody is known before they are in. */
  signIn?: SignInSwitch;
  /** What it is, for whoever has never opened it; then what is special about it here. */
  about: string;
  /** What it is called in Russian: the panel's search finds it by these, and nobody sees them. */
  keywords: string;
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
const levels = (names: readonly string[]) => names.map((name) => `Level ${name}`);

/** Everything a person can do, in the order of the admin's list. Who gets it is worked out from the plans, not written here. */
export const FEATURE_CATALOG: readonly CatalogSection[] = [
  {
    category: "Translation and dictionary",
    name: "Translation",
    items: [
      {
        name: "Translation card",
        about:
          "A word or phrase with its translations, meaning and examples. Its number is also the day's shared credits",
        keywords: "перевод карточка перевести слово фраза кредиты",
        feature: "translation",
        gate: { limit: "translations" },
      },
      {
        name: "Clarify, other meaning",
        about: "Translate again with a hint, or in another sense",
        keywords: "уточнить другое значение смысл контекст",
        feature: "clarification",
        gate: { key: "clarification" },
      },
      {
        name: "Etymology",
        about: "Where the word comes from",
        keywords: "этимология происхождение слова",
        feature: "etymology",
        gate: { key: "etymology" },
      },
      {
        name: "Word audio",
        about: "Hear how a word sounds",
        keywords: "озвучка произношение аудио звук послушать голос",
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
        about: "Say it out loud instead of typing",
        keywords: "голосовой ввод голосовые сообщения микрофон диктовка",
        feature: "voiceInput",
        gate: { key: "voiceInput" },
        modes: ["Translation", "Mentor", "Grammar check", "Explain it to the monster"],
      },
      {
        name: "Words from a photo",
        about: "Take a photo of a page and save words from it",
        keywords: "слова с фото фотография снимок картинка",
        feature: "photo",
        gate: { limit: "photo" },
      },
      {
        name: "Photo translation",
        about: "The whole text, translated on the photo itself. Its number is never shown to people",
        keywords: "перевод фото фотография меню вывеска картинка",
        feature: "photoTranslate",
        gate: { key: "photoTranslate", limit: "photoTranslate" },
      },
      {
        name: "Card template",
        about: "What a card shows, and in which order",
        keywords: "вид карточки шаблон поля порядок",
        feature: "cardTemplate",
      },
    ],
  },
  {
    category: "Translation and dictionary",
    name: "Dictionary",
    items: [
      {
        name: "Own dictionaries",
        about: "Saved words, sorted into dictionaries",
        keywords: "словарь словари сохранённые слова папки",
        feature: "dictionary",
      },
      {
        name: "Translate while adding a word (bot)",
        about: "A word typed into a dictionary in the bot gets its translation by itself",
        keywords: "добавить слово в словарь бот",
        gate: { pool: "dictionaryTranslate" },
      },
      {
        name: "Shared dictionaries",
        about: "One dictionary for several friends, each in the languages they learn",
        keywords: "общие словари совместный словарь с друзьями",
        feature: "sharedDictionaries",
      },
      {
        name: "Word packs",
        about: "Publishing a dictionary for others",
        keywords: "наборы слов подборки публикация словаря",
        feature: "wordPacks",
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
        about:
          "The browser extension translates a word on any page. Words added from a photo are translated from the same number. More can be opened for one person",
        keywords: "расширение для браузера быстрый перевод страница сайт",
        feature: "extension",
        gate: { limit: "extension" },
        modes: ["Translation", "Meaning", "About the word", "Synonyms", "Examples", "Usage"],
      },
    ],
  },
  {
    category: "Games",
    name: "Word games",
    items: [
      {
        name: "Word snake",
        about: "Swipe through the letters and build words",
        keywords: "змейка слов игра буквы",
        feature: "snake",
        modes: ["Own words", "New words", "Phrases and phrasal verbs"],
      },
      {
        name: "Feed the monster",
        about: "Catch falling sweets with the right word before they land",
        keywords: "накорми монстра игра конфеты",
        feature: "feed",
        modes: ["One language", "All languages mixed", "No hurry"],
      },
      {
        name: "Explain it to the monster",
        about: "Describe a word in your own words, and the monster guesses it",
        keywords: "объясни монстру игра описать слово",
        feature: "explain",
        gate: { limit: "explain" },
        parts: [
          {
            name: "Describe by voice",
            about: "Say the description out loud instead of typing",
            keywords: "описать голосом объясни монстру микрофон",
            gate: { key: "voiceInput", limit: "explain" },
          },
        ],
      },
      {
        name: "Crack the code",
        about: "Read the clues, find the only answer and open the lock",
        keywords: "отгадай шифр замок код игра загадка",
        feature: "lock",
        modes: ["Easy", "Medium", "Hard"],
      },
    ],
  },
  {
    category: "Games",
    name: "English games",
    items: [
      {
        name: "Run by the phrase",
        about: "Run into the word that continues the phrase, and jump over barriers. Shown to those who learn English",
        keywords: "беги по фразе бег раннер игра",
        feature: "run",
        modes: [...RUN_TOPICS.map((topic) => RUN_TOPIC_NAMES[topic]), ...levels(RUN_LEVELS)],
      },
      {
        name: "Word slope",
        about: "Ride down the slope and learn phrasal verbs and collocations. Shown to those who learn English",
        keywords: "словесный спуск лыжи склон игра коллокации",
        feature: "slope",
        modes: [...PAIR_KINDS.map((kind) => PAIR_KIND_NAMES[kind]), ...levels(PAIR_LEVELS)],
      },
      {
        name: "Radio intercept",
        about: "Catch a voice through the noise and put together the phrase. Shown to those who learn English",
        keywords: "радиоперехват радио слушать аудирование игра",
        feature: "radio",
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
        about: "English from the first words, harder step by step",
        keywords: "детский режим дети ребёнок",
        feature: "kids",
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
      {
        name: "Word picks",
        about: "Fresh words on a chosen topic",
        keywords: "подбор слов новые слова тема",
        feature: "pick",
        gate: { pool: "wordPick" },
      },
      {
        name: "Expressions",
        about: "Idioms and sayings native speakers use",
        keywords: "выражения идиомы поговорки цитаты",
        feature: "expressions",
        gate: { pool: "expression" },
      },
      {
        name: "Words from videos",
        about: "Useful phrases from a YouTube video. Whoever has no videos in the plan may try one starter video",
        keywords: "слова из видео ютуб ролик субтитры",
        feature: "videos",
        gate: { limit: "videos" },
        modes: ["YouTube link", "Popular creators", "Search"],
      },
      {
        name: "Words from articles",
        about: "Words worth learning from any article online",
        keywords: "слова из статей статья ссылка чтение",
        feature: "articles",
        gate: { pool: "article" },
      },
    ],
  },
  {
    category: "Activities",
    name: "Practise",
    items: [
      {
        name: "Review (cards)",
        about: "Saved words come back as cards when it is time to remember them",
        keywords: "повторение карточки интервальное слова",
        feature: "cards",
        modes: ["Due words", "Ahead of time", "Card front settings"],
      },
      {
        name: "Grammar lessons",
        about: "Topics with a rule and exercises, English first",
        keywords: "грамматика уроки правила упражнения",
        feature: "rules",
      },
      {
        name: "Grammar check",
        about: "Write a sentence and see its mistakes fixed",
        keywords: "проверка грамматики ошибки исправить текст",
        feature: "grammar",
        gate: { limit: "grammar" },
      },
      {
        name: "My mistakes",
        about: "Mistakes from every section, until each one is fixed",
        keywords: "мои ошибки работа над ошибками",
        feature: "mistakes",
      },
      {
        name: "English in memes",
        about: "Real memes to describe in English",
        keywords: "английский по мемам мемы картинки",
        feature: "memes",
        gate: { limit: "memes" },
        parts: [
          {
            name: "Describe a meme by voice",
            about: "Say what is on the meme out loud instead of typing",
            keywords: "описать мем голосом микрофон",
            gate: { key: "voiceInput", limit: "memes" },
          },
        ],
      },
      {
        name: "Ascent",
        about: "Level by level up to the goal, with a plan for every day",
        keywords: "восхождение путь план на день цель уровень тест",
        feature: "path",
        modes: ["Level test", "Plan for the day"],
      },
      {
        name: "Short route",
        about: "7, 14 or 30 days over the steps of the Ascent, open without the Ascent itself",
        keywords: "короткий маршрут короткие планы неделя месяц дни новичок",
        feature: "shortRoute",
        modes: ["Level test", "Plan for the day"],
      },
    ],
  },
  {
    category: "Activities",
    name: "Mentor and lessons",
    items: [
      {
        name: "Mentor",
        about: "Ask about a word, grammar or anything in the language",
        keywords: "ментор наставник чат вопрос ии помощник",
        feature: "mentor",
        gate: { key: "mentor", limit: "mentor" },
        modes: ["Chat with topics", "Question about a word", "Reply to a card (bot)"],
      },
      {
        name: "Lesson with a teacher",
        about: "Records a lesson on Preply, Zoom or Telegram and reviews it",
        keywords: "урок с преподавателем учитель запись разбор",
        feature: "lesson",
        gate: { limit: "lessons" },
        modes: ["Browser tab", "App on the computer", "Another device"],
      },
      {
        name: "Conversation with the tutor",
        about: "Live voice talk, counted in minutes. In no menu: opens by its address",
        keywords: "разговор живой голосовой репетитор наставник минуты",
        feature: "talk",
        gate: { limit: "talk" },
      },
    ],
  },
  {
    category: "Every day and friends",
    name: "Every day",
    items: [
      {
        name: "Word of the day",
        about: "One new word a day, by the learner's level",
        keywords: "слово дня ежедневное",
        feature: "wordOfDay",
      },
      {
        name: "Notifications",
        about: "Words and reminders at the time a person chose",
        keywords: "уведомления напоминания рассылка пуш",
        feature: "notifications",
        modes: ["Suggested words", "Words to review", "Words in context", "Expressions"],
      },
      {
        name: "Progress, goals and rewards",
        about: "What was learned, goals for the day and the week, and rewards",
        keywords: "прогресс цели награды статистика серия",
        feature: "progress",
      },
    ],
  },
  {
    category: "Every day and friends",
    name: "Friends",
    items: [
      {
        name: "Friends",
        about: "Find each other, send words and see how it goes",
        keywords: "друзья приглашения отправить слово",
        feature: "friends",
        modes: ["Invitations", "Sending words", "Friend's dictionary"],
      },
    ],
  },
  {
    category: "Account",
    name: "Signing in (website)",
    items: [
      {
        name: "Telegram",
        about: "Always on, so that nobody is left without a way in",
        keywords: "вход телеграм войти авторизация",
      },
      {
        name: "Google",
        about: "Signing in with a Google account",
        keywords: "вход гугл войти авторизация почта",
        signIn: "google",
      },
      {
        name: "Face ID, fingerprint or PIN",
        about: "Passkeys: signing in without a password",
        keywords: "вход отпечаток пальца лицо ключ доступа",
        signIn: "passkey",
      },
    ],
  },
];
