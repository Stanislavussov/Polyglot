export type SettingsGroup =
  | "ai-defaults"
  | "notifications"
  | "srs"
  | "dictionary"
  | "video-vocabulary"
  | "tts"
  | "stt"
  | "mentor"
  | "motivation";

export interface SettingsField {
  key: string;
  label: string;
  about: string;
  /** Nothing in the product reads it: the page says so instead of letting the owner wonder why nothing changed. */
  unused?: true;
  /** The only values the API takes. */
  options?: readonly { value: string; label: string }[];
}

export interface SettingsTab {
  key: SettingsGroup;
  label: string;
  about: string;
  /** What the owner may call it in Russian; searched, never shown. */
  keywords: string;
  /** Empty: the tab brings a form of its own, with a list of models the plain one cannot show. */
  fields: readonly SettingsField[];
}

/** The settings and what each one does: the page shows them, the search finds them. */
export const SETTINGS_TABS: readonly SettingsTab[] = [
  {
    key: "ai-defaults",
    label: "AI defaults",
    about: "How the AI answers where a model or a feature has no setting of its own.",
    keywords: "ии по умолчанию",
    fields: [
      {
        key: "maxTokens",
        label: "Longest answer, tokens",
        about: "Higher values allow longer answers, but they cost more and take longer.",
      },
      {
        key: "temperature",
        label: "Temperature",
        about: "From 0 to 2. Lower is more consistent, higher is more creative.",
      },
      {
        key: "frequencyPenalty",
        label: "Frequency penalty",
        about: "Holds back repeated words and phrases. Raise it when answers repeat themselves.",
      },
      {
        key: "maxRetries",
        label: "Retries",
        about: "How many times a failed AI request is tried again before the person sees an error.",
      },
      {
        key: "requestTimeoutMs",
        label: "Time limit, milliseconds",
        about:
          'How long one AI request may take, retries included, before it is stopped and the person sees a "taking longer" message. Keep it below 90000: that is when the bot stops waiting, and a longer request would go on for nobody.',
      },
    ],
  },
  {
    key: "notifications",
    label: "Notifications",
    about: "What a person gets who switches notifications on and has not chosen for themselves.",
    keywords: "уведомления напоминания",
    fields: [
      {
        key: "defaultTime",
        label: "Default time",
        about:
          "24-hour HH:MM, in the person's own time zone. Given once, when they first switch notifications on. Changing it moves nobody who already has a time.",
      },
      {
        key: "defaultType",
        label: "Default kind",
        about: "What would be sent until they choose for themselves.",
        unused: true,
        options: [
          { value: "suggested", label: "Suggested words" },
          { value: "srs", label: "Words to review" },
          { value: "contextual", label: "Words in context" },
          { value: "expressions", label: "Expressions" },
        ],
      },
      {
        key: "inactivityDays",
        label: "Days until inactive",
        about: "After how many quiet days a person would count as inactive.",
        unused: true,
      },
      {
        key: "notificationTimesLimit",
        label: "Most times a day",
        about: "How many notification times one person could set.",
        unused: true,
      },
    ],
  },
  {
    key: "srs",
    label: "Review schedule",
    about: "Spaced repetition (SRS). The schedule is worked out in the code today, so nothing here changes it.",
    keywords: "повторение интервалы карточки",
    fields: [
      {
        key: "minEaseFactor",
        label: "Lowest ease factor",
        about: "Where a hard card would stop coming back more often.",
        unused: true,
      },
      {
        key: "defaultEaseFactor",
        label: "Starting ease factor",
        about: "What a new card would start with.",
        unused: true,
      },
    ],
  },
  {
    key: "dictionary",
    label: "Review session",
    about: "How many saved words one session takes from the dictionary.",
    keywords: "словарь повторение карточек за раз",
    fields: [
      {
        key: "flashcardLimit",
        label: "Cards in one session",
        about: "Due cards go first, then cards ahead of time fill the rest.",
      },
    ],
  },
  {
    key: "video-vocabulary",
    label: "Videos and articles",
    about: "How many phrases a video or an article gives, and which model finds them. A longer one gives more.",
    keywords: "слова из видео статей ютуб",
    fields: [
      {
        key: "monthlyLimit",
        label: "Videos a month",
        about: "How many videos a person can process is set for each plan, on All features.",
        unused: true,
      },
      { key: "minPhrases", label: "Fewest phrases", about: "Even a short one gives at least this many." },
      { key: "maxPhrases", label: "Most phrases", about: "Even a long one gives no more than this." },
      {
        key: "extractionModelId",
        label: "Model",
        about: "The OpenRouter id of the model. It also translates video titles and describes the channels.",
      },
    ],
  },
  {
    key: "tts",
    label: "Word audio",
    about: "Speech model, voice and longest text for the pronunciation button.",
    keywords: "озвучка произношение голос",
    fields: [],
  },
  {
    key: "stt",
    label: "Voice input",
    about: "The model that writes voice messages down, and the longest message.",
    keywords: "голосовой ввод распознавание речи микрофон",
    fields: [],
  },
  {
    key: "mentor",
    label: "Mentor",
    about: "The mentor's model and longest answer. Without a model of its own it follows the person's plan.",
    keywords: "ментор наставник чат",
    fields: [],
  },
  {
    key: "motivation",
    label: "Motivation",
    about: "What people see about their progress, and what is recorded for it.",
    keywords: "мотивация прогресс цели похвала",
    fields: [
      {
        key: "recordingEnabled",
        label: "Record progress",
        about: "Leave it on: what is not recorded while it is off can never be restored.",
      },
      {
        key: "enabled",
        label: "Show progress",
        about: "On the website, in the bot's /progress and as the weekly line in notifications.",
      },
      {
        key: "praiseEnabled",
        label: "Praise",
        about: "A line about a milestone on translation cards and at the end of a session.",
      },
      { key: "recoveryEnabled", label: "Welcome back", about: "A line for whoever was away for 7 days or more." },
      {
        key: "progressGoalsEnabled",
        label: "Goals",
        about: "Goals beside the progress: today's cards, the week's rhythm and the number of words.",
      },
      {
        key: "progressDayTaskReviews",
        label: "Cards for the day's goal",
        about: "How many cards a person reviews in a day to reach it.",
      },
      {
        key: "progressRhythmDays",
        label: "Days for the week's rhythm",
        about: "How many of the last seven days a person has to study.",
      },
    ],
  },
];

/** `#tts` opens a tab, `#ai-defaults.temperature` one setting in it. */
export const settingsHref = (tab: SettingsTab, field?: SettingsField): string =>
  `/settings#${tab.key}${field ? `.${field.key}` : ""}`;

export function settingsPlace(hash: string): { tab: SettingsTab; field: string | null } | null {
  const [key, field] = hash.replace(/^#/, "").split(".");
  const tab = SETTINGS_TABS.find((candidate) => candidate.key === key);
  return tab ? { tab, field: field ?? null } : null;
}
