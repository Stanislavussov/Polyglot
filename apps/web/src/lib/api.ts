import type {
  AuthenticationResponseJSON,
  Companion,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import { browserZone } from "./browser-zone";
import { outdatedBy } from "./required-update";
import { loginUrl } from "./return-path";
import { noteServerPlan } from "./server-plan";
import { noteWrite } from "./server-writes";
import type {
  AskFriendOutcome,
  AudioAccess,
  CardDetailsPart,
  CardFrontFields,
  ClarificationOption,
  Dictionary,
  DictionaryFilterState,
  DictionaryInvitation,
  DictionaryPage,
  DictionaryPeople,
  DictionarySort,
  EntryDetail,
  ExtensionConnection,
  ExtensionHistoryPage,
  FirstWords,
  FriendCard,
  FriendInList,
  FriendInviteAnswer,
  HistoryWord,
  IssueReport,
  LearnerProfile,
  LevelStep,
  LinkWord,
  LoaderPhrases,
  LookupSections,
  Me,
  MentorTurn,
  NotificationPatch,
  PathHistory,
  PathLanguage,
  PathPatch,
  PhotoTranslation,
  PhotoWordsResult,
  PlanInfo,
  Progress,
  PromoAnswer,
  PushSubscriptionBody,
  Rating,
  ReviewState,
  Rewards,
  SceneTurn,
  Settings,
  SettingsPatch,
  SettleOutcome,
  ShareableWord,
  TemplateFields,
  TemplateState,
  TestAccount,
  TranslateAnswer,
  TranslateResult,
  WelcomeEnding,
  WordHistory,
  WordOfDay,
} from "./types";

interface ErrorBody {
  code?: string;
  message?: string;
  // limit: "plan" | "daily_ceiling"; rejected: why the text cannot be translated
  reason?: string;
  resetAt?: string;
  maxLength?: number;
  // needs_clarification, needs_language
  sourceLang?: string;
  options?: ClarificationOption[];
  languages?: string[];
  kind?: "ambiguous" | "unrecognized";
  text?: string;
  // add_language
  lang?: string;
  supported?: boolean;
  // feature_locked, mentor_limit
  feature?: string;
  limit?: number;
  // voice_too_long
  max?: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ErrorBody,
  ) {
    super(body.message ?? body.code ?? `HTTP ${status}`);
    this.name = "ApiError";
  }

  get code(): string | undefined {
    return this.body.code;
  }
}

const LOGIN_PATH = "/login/";

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: Pick<RequestInit, "keepalive"> = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...options,
  });

  noteServerPlan(response);
  // Whatever it refused, the cause is this old page: neither a sign-in nor another try would help.
  if (outdatedBy(response) && !response.ok) throw new ApiError(426, { code: "update_required" });

  // Back to the same page after signing in: a lost session should cost a login, not the learner's place.
  if (response.status === 401 && window.location.pathname !== LOGIN_PATH) {
    window.location.replace(loginUrl(window.location.pathname, window.location.search));
  }

  if (!response.ok) {
    const parsed: ErrorBody = await response.json().catch(() => ({}));
    throw new ApiError(response.status, parsed);
  }

  noteWrite(method, path);
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

const NDJSON = "application/x-ndjson";

type TranslateLine =
  | { type: "preview"; card: TranslateResult }
  | { type: "done"; card: TranslateResult }
  | { type: "error"; status: number; body: ErrorBody };

/**
 * POST /translate, reading the card as it settles: `onPreview` gets each partial
 * card, the promise the final one. Errors throw the same ApiError as `request`,
 * and a server that answers with plain JSON is read as before.
 */
async function translateProgressive(
  text: string,
  answer: TranslateAnswer,
  onPreview: (card: TranslateResult) => void,
  signal?: AbortSignal,
): Promise<TranslateResult> {
  const response = await fetch("/api/translate", {
    method: "POST",
    signal,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: `${NDJSON}, application/json` },
    // To have whole cards again, drop `lazyDetails` here and in use-word-explore.ts.
    body: JSON.stringify({ text, ...answer, lazyDetails: true }),
  });
  noteServerPlan(response);
  if (response.status === 401 && window.location.pathname !== LOGIN_PATH) {
    window.location.replace(loginUrl(window.location.pathname, window.location.search));
  }
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  if (!response.headers.get("content-type")?.includes(NDJSON) || !response.body) {
    return (await response.json()) as TranslateResult;
  }

  // A holder, not a `let`: TypeScript does not see the callback assign it.
  const settled: { card: TranslateResult | null } = { card: null };
  await readNdjson<TranslateLine>(response.body, (line) => {
    if (line.type === "preview") onPreview(line.card);
    else if (line.type === "done") settled.card = line.card;
    else throw new ApiError(line.status, line.body);
    return settled.card !== null;
  });
  if (settled.card === null) throw new ApiError(500, {});
  return settled.card;
}

/**
 * Reads a JSON-lines body, handing each line over as it arrives; `onLine` returns true to stop.
 * A line that is not JSON reads as a server error, like a broken plain-JSON reply.
 */
export async function readNdjson<T>(body: NonNullable<Response["body"]>, onLine: (line: T) => boolean): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffered += value ?? "";
    const lines = buffered.split("\n");
    buffered = done ? "" : (lines.pop() ?? "");
    for (const raw of lines) {
      if (raw.trim() === "") continue;
      let line: T;
      try {
        line = JSON.parse(raw) as T;
      } catch {
        throw new ApiError(500, {});
      }
      if (onLine(line)) {
        await reader.cancel().catch(() => undefined);
        return;
      }
    }
    if (done) return;
  }
}

export async function fetchAudio(path: string, body?: unknown): Promise<Blob> {
  const response = await fetch(
    path,
    body === undefined
      ? { credentials: "same-origin" }
      : {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok) {
    const parsed: ErrorBody = await response.json().catch(() => ({}));
    throw new ApiError(response.status, parsed);
  }
  return response.blob();
}

async function sendPhoto<T>(path: string, jpeg: Blob): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "image/jpeg" },
    body: jpeg,
  });
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  return (await response.json()) as T;
}

export function zoneQuery(): string {
  const zone = browserZone();
  return zone ? `?tz=${encodeURIComponent(zone)}` : "";
}

/** Which words to review: one dictionary, those never recalled yet, or the due ones recalled before; without any, whatever is due. */
export interface ReviewDeck {
  dictionary?: number;
  unlearnt?: boolean;
  learnt?: boolean;
  /** Of the day's plan: its words are of one language. */
  lang?: string;
  /** A day gone by on the Path, `YYYY-MM-DD`, in `lang`. */
  day?: string;
}

export const api = {
  authConfig: () =>
    request<{ botId: number; botLoginUrl: string; devLogin: boolean; googleClientId: string | null; passkey: boolean }>(
      "GET",
      "/auth/config",
    ),
  loginWithGoogle: (credential: string) => request<Me>("POST", "/auth/google", { credential }),
  signInMethods: () => request<{ methods: string[] }>("GET", "/auth/methods"),
  linkTelegram: (user: TelegramLoginUser) => request<{ methods: string[] }>("POST", "/auth/link/telegram", user),
  linkGoogle: (credential: string) => request<{ methods: string[] }>("POST", "/auth/link/google", { credential }),
  passkeyRequest: () => request<PublicKeyCredentialRequestOptionsJSON>("POST", "/auth/passkey/request"),
  loginWithPasskey: (answer: AuthenticationResponseJSON) => request<Me>("POST", "/auth/passkey", answer),
  newPasskeyRequest: () => request<PublicKeyCredentialCreationOptionsJSON>("POST", "/auth/passkey/new/request"),
  signUpWithPasskey: (answer: RegistrationResponseJSON) => request<Me>("POST", "/auth/passkey/new", answer),
  linkPasskeyRequest: () => request<PublicKeyCredentialCreationOptionsJSON>("POST", "/auth/link/passkey/request"),
  linkPasskey: (answer: RegistrationResponseJSON) =>
    request<{ methods: string[] }>("POST", "/auth/link/passkey", answer),
  extensions: () => request<{ items: ExtensionConnection[] }>("GET", "/extensions"),
  extensionCode: (challenge: string) => request<{ code: string }>("POST", "/extensions/code", { challenge }),
  disconnectExtension: (id: number) => request<void>("DELETE", `/extensions/${id}`),
  extensionHistory: (before?: number) =>
    request<ExtensionHistoryPage>("GET", `/extensions/history${before ? `?before=${before}` : ""}`),
  forgetExtensionWord: (id: number) => request<void>("DELETE", `/extensions/history/${id}`),
  clearExtensionHistory: () => request<void>("DELETE", "/extensions/history"),
  lookupSections: () => request<LookupSections>("GET", "/extensions/sections"),
  saveLookupSections: (sections: LookupSections["sections"]) =>
    request<LookupSections>("PUT", "/extensions/sections", { sections }),
  devLogin: () => request<Me>("POST", "/auth/dev"),
  /** `me` is null until the learner confirms in the bot. */
  claimBotSignIn: (secret: string) => request<{ me: Me | null }>("POST", "/auth/telegram/claim", { secret }),
  loginWithTelegram: (user: TelegramLoginUser) => request<Me>("POST", "/auth/telegram", user),
  testAccounts: () => request<{ items: TestAccount[] }>("GET", "/test-accounts"),
  createTestAccount: () => request<{ id: number }>("POST", "/test-accounts"),
  openTestAccount: (id: number) => request<{ id: number }>("POST", `/test-accounts/${id}/open`),
  deleteTestAccount: (id: number) => request<void>("DELETE", `/test-accounts/${id}`),
  /** `leaves`: whose session this browser had: the admin's own, another test account's, or neither. */
  openTestLink: (token: string) =>
    request<{ id: number; leaves: "admin" | "test" | "other" }>("POST", "/auth/test-link", { token }),
  leaveTestAccount: () => request<{ id: number }>("POST", "/test-accounts/leave"),
  logout: () => request<void>("POST", "/auth/logout"),
  saveProfile: (profile: LearnerProfile) => request<LearnerProfile>("PATCH", "/profile", profile),
  rewards: () => request<Rewards>("GET", "/rewards"),
  rewardsSeen: () => request<void>("POST", "/rewards/seen"),
  friends: () => request<{ items: FriendInList[] }>("GET", "/friends"),
  friendCounts: () =>
    request<
      Pick<Me, "friendRequests" | "newWords" | "newReactions" | "dictionaryInvites" | "climbAsks" | "newRewards">
    >("GET", "/friends/counts"),
  askFriend: (nickname: string) =>
    request<{ outcome: AskFriendOutcome; items: FriendInList[] }>("POST", "/friends", { nickname }),
  answerFriend: (id: number, accept: boolean) =>
    request<{ items: FriendInList[] }>("POST", `/friends/${id}/answer`, { accept }),
  removeFriend: (id: number) => request<{ items: FriendInList[] }>("DELETE", `/friends/${id}`),
  friendCard: (id: number) => request<FriendCard>("GET", `/friends/${id}`),
  showProgress: (shown: boolean) => request<{ shown: boolean }>("PUT", "/profile/shows-progress", { shown }),
  friendWords: (id: number, before?: number) =>
    request<WordHistory>("GET", `/friends/${id}/words${before ? `?before=${before}` : ""}`),
  sendWord: (id: number, word: ShareableWord) => request<HistoryWord>("POST", `/friends/${id}/words`, word),
  seenWords: (id: number) => request<Pick<Me, "newWords" | "newReactions">>("POST", `/friends/${id}/words/seen`),
  reactToWord: (id: number, wordId: number, reaction: string | null) =>
    request<void>("PATCH", `/friends/${id}/words/${wordId}`, { reaction }),
  saveFriendWord: (id: number, wordId: number) =>
    request<{ entryId: number }>("POST", `/friends/${id}/words/${wordId}/save`),
  friendInvite: () => request<{ token: string }>("POST", "/friends/invite"),
  wordLink: (word: ShareableWord) => request<{ token: string; word: LinkWord }>("POST", "/friends/invite/word", word),
  openFriendInvite: (token: string) => request<FriendInviteAnswer>("POST", "/friends/invite/open", { token }),
  acceptFriendInvite: (token: string) => request<FriendInviteAnswer>("POST", "/friends/invite/accept", { token }),
  // The zone tells the server when the morning comes for a learner who never set one.
  me: () => request<Me>("GET", `/me${zoneQuery()}`),
  settings: () => request<Settings>("GET", "/settings"),
  updateSettings: (patch: SettingsPatch) => request<Settings>("PATCH", "/settings", patch),
  updateNotifications: (patch: NotificationPatch) => request<Settings>("PATCH", "/settings/notifications", patch),
  pushSubscribe: (body: PushSubscriptionBody) => request<Settings>("POST", "/push/subscribe", body),
  pushUnsubscribe: (endpoint: string) => request<Settings>("POST", "/push/unsubscribe", { endpoint }),
  cardFront: () => request<CardFrontFields>("GET", "/settings/card"),
  setCardFront: (field: keyof CardFrontFields, enabled: boolean) =>
    request<CardFrontFields>("PATCH", "/settings/card", { field, enabled }),
  template: () => request<TemplateState>("GET", "/template"),
  saveTemplate: (fields: TemplateFields) => request<TemplateState>("PUT", "/template", { fields }),
  resetTemplate: () => request<TemplateState>("DELETE", "/template"),
  previewTemplate: (fields: TemplateFields) => request<TranslateResult>("POST", "/template/preview", { fields }),
  plan: () => request<PlanInfo>("GET", "/plan"),
  /** `offer`: for the lower price that was shown; refused once it is over. */
  checkout: (plan: string, offer = false) => request<{ url: string }>("POST", "/plan/checkout", { plan, offer }),
  setRenewal: (on: boolean) => request<{ renews: boolean }>("POST", "/plan/renewal", { on }),
  settlePayment: (chargeId: string) => request<{ outcome: SettleOutcome }>("POST", "/plan/settle", { chargeId }),
  checkPromo: (code: string) => request<PromoAnswer>("POST", "/promo/check", { code }),
  activatePromo: (code: string) => request<PromoAnswer>("POST", "/promo/activate", { code }),
  report: (report: IssueReport) => request<void>("POST", "/report", report),
  dictionaries: () => request<{ items: Dictionary[] }>("GET", "/dictionaries"),
  createDictionary: (name: string, icon: string | null) => request<Dictionary>("POST", "/dictionaries", { name, icon }),
  setDictionaryIcon: (id: number, icon: string | null) =>
    request<Dictionary>("PATCH", `/dictionaries/${id}/icon`, { icon }),
  renameDictionary: (id: number, name: string) => request<Dictionary>("PATCH", `/dictionaries/${id}`, { name }),
  dictionaryPeople: (id: number) => request<DictionaryPeople>("GET", `/dictionaries/${id}/people`),
  inviteToDictionary: (id: number, friendId: number) =>
    request<DictionaryPeople>("POST", `/dictionaries/${id}/people`, { friendId }),
  removeFromDictionary: (id: number, personId: number) =>
    request<DictionaryPeople>("DELETE", `/dictionaries/${id}/people/${personId}`),
  createSharedDictionary: (friendId: number, name: string, icon: string | null) =>
    request<{ dictionaryId: number }>("POST", `/friends/${friendId}/dictionaries`, { name, icon }),
  dictionaryInvitations: () => request<{ items: DictionaryInvitation[] }>("GET", "/dictionary-invitations"),
  answerDictionaryInvitation: (sharedId: number, accept: boolean) =>
    request<{ dictionaryId: number | null }>("POST", `/dictionary-invitations/${sharedId}`, { accept }),
  deleteDictionary: (id: number) => request<void>("DELETE", `/dictionaries/${id}`),
  /** Into another dictionary; with `from`, out of that one too (move). */
  placeEntry: (entryId: number, to: number, from?: number) =>
    request<Dictionary & { full: boolean }>("POST", `/dictionary/${entryId}/dictionaries`, { to, from }),
  /** Links words to a dictionary; they stay where they were. */
  addWords: (dictionaryId: number, entryIds: number[]) =>
    request<{ added: number; full: boolean }>("POST", `/dictionaries/${dictionaryId}/entries`, { entryIds }),
  /** `notIn`: only words that dictionary does not have yet. */
  dictionary: (
    query: {
      q: string;
      sort: DictionarySort;
      page: number;
      dictionary?: number;
      notIn?: number;
    } & Partial<DictionaryFilterState>,
  ) => {
    const params = new URLSearchParams({ q: query.q, sort: query.sort, page: String(query.page) });
    if (query.dictionary) params.set("dictionary", String(query.dictionary));
    if (query.notIn) params.set("notIn", String(query.notIn));
    for (const key of ["type", "difficulty", "review"] as const) {
      const value = query[key];
      if (value) params.set(key, value);
    }
    return request<DictionaryPage>("GET", `/dictionary?${params}`);
  },
  loaderPhrases: (kind: "translate") => request<LoaderPhrases>("GET", `/loader/${kind}`),
  translate: (text: string, answer: TranslateAnswer = {}) =>
    request<TranslateResult>("POST", "/translate", { text, ...answer }),
  translateProgressive,
  photoWords: (jpeg: Blob) => sendPhoto<PhotoWordsResult>("/photo/words", jpeg),
  /** `from`: the language the learner named; null lets the server find it out. */
  photoTranslate: (jpeg: Blob, from: string | null) =>
    sendPhoto<PhotoTranslation>(`/photo/translate${from ? `?from=${from}` : ""}`, jpeg),
  /** `context`: the sentence around the word, which decides between its meanings. */
  photoLookup: (text: string, sourceLang: string, context?: string) =>
    request<{ text: string; sourceLang: string; translation: string; saved: boolean; canSave: boolean }>(
      "POST",
      "/photo/lookup",
      { text, sourceLang, context },
    ),
  photoSave: (text: string, sourceLang: string, context?: string) =>
    // Kept alive: the learner was told "saved" and may leave the page the next moment.
    request<{ entryId: number }>("POST", "/photo/save", { text, sourceLang, context }, { keepalive: true }),
  etymology: (card: { original: string; sourceLang: string; inputType: "word" | "phrase" }) =>
    request<{ etymology: string }>("POST", "/translate/etymology", card),
  /** One folded part of a shown card, asked with the signed card itself. */
  cardDetails: (token: string, part: string) => request<CardDetailsPart>("POST", "/translate/details", { token, part }),
  mentor: (body: {
    card: TranslateResult;
    question?: string;
    explain?: boolean;
    etymology?: string;
    history: MentorTurn[];
  }) => request<{ question: string; answer: string }>("POST", "/mentor", body),
  setDifficulty: (entryId: number, difficulty: "hard" | "normal" | "easy") =>
    request<void>("PUT", `/dictionary/${entryId}/difficulty`, { difficulty }),
  entryEtymology: (entryId: number) => request<{ etymology: string }>("POST", `/dictionary/${entryId}/etymology`),
  entryMentor: (entryId: number, body: { question?: string; history: MentorTurn[] }) =>
    request<{ question: string; answer: string }>("POST", `/dictionary/${entryId}/mentor`, body),
  entry: (entryId: number) => request<EntryDetail>("GET", `/dictionary/${entryId}`),
  // With a dictionary, a word kept in another one only leaves this list (the bot's dictionary delete).
  saveTranslation: (token: string) =>
    // Kept alive: the card already shows "saved" and the learner may leave the page. Browsers refuse such a body over 64 KB.
    request<{ entryId: number }>("POST", "/translate/save", { token }, { keepalive: token.length < 30_000 }),
  removeEntry: (entryId: number, dictionary?: number) =>
    request<void>("DELETE", `/dictionary/${entryId}${dictionary ? `?dictionary=${dictionary}` : ""}`),
  restoreEntry: (entryId: number, dictionary?: number) =>
    request<void>("POST", `/dictionary/${entryId}/restore${dictionary ? `?dictionary=${dictionary}` : ""}`),
  /** The spoken word as audio bytes; the server picks the text from the saved entry. */
  audio: (entryId: number, lang: string): Promise<Blob> =>
    fetchAudio(`/api/dictionary/${entryId}/audio/${encodeURIComponent(lang)}`),
  /** A word picker item, spoken before it is saved; the server reads the word from the stored item. */
  pickAudio: (itemId: number): Promise<Blob> => fetchAudio(`/api/word-picker/items/${itemId}/audio`),
  /** A ready-made word of the word game; the server takes its text from the set. */
  starterAudio: (id: string, language: string): Promise<Blob> =>
    fetchAudio(`/api/games/snake/starters/audio?${new URLSearchParams({ id, language })}`),
  /** A sentence of a riddle in "Crack the code" or a word of its lock; the server takes the text from the game's books. */
  lockAudio: (id: string): Promise<Blob> => fetchAudio(`/api/games/lock/audio?${new URLSearchParams({ id })}`),
  wordOfDay: () => request<{ word: WordOfDay | null }>("GET", "/word-of-day"),
  saveWordOfDay: (id: number, language: string) =>
    request<{ entryId: number }>("POST", `/word-of-day/${id}/save`, { language }),
  /** The word of the day before it is saved; the server takes its text from the table. */
  wordOfDayAudio: (id: number, language: string): Promise<Blob> =>
    fetchAudio(`/api/word-of-day/${id}/audio?${new URLSearchParams({ language })}`),
  /** A fresh translation, spoken before it is saved; the signed card names the words. */
  translateAudio: (token: string, lang: string): Promise<Blob> => fetchAudio("/api/translate/audio", { token, lang }),
  /** An expression from the feed, which is stored nowhere; the signed token names its text. */
  expressionAudio: (token: string): Promise<Blob> => fetchAudio("/api/expressions/audio", { token }),
  onboarding: () => request<{ onboarded: boolean; step: number }>("GET", "/onboarding"),
  firstWords: () => request<{ words: FirstWords | null; audio: AudioAccess }>("GET", "/onboarding/words"),
  saveFirstWord: (id: string, language: string) =>
    request<{ entryId: number }>("POST", "/onboarding/words", { id, language }),
  onboardingStep: (step: "native" | "languages" | "demo") => request<void>("POST", "/onboarding/step", { step }),
  completeOnboarding: (quick = false) => request<WelcomeEnding>("POST", "/onboarding/complete", { quick }),
  /** The bot's voice message: the server transcribes a WAV recording with the same model and gate. */
  transcribe: async (audio: Blob): Promise<{ text: string }> => {
    const response = await fetch("/api/voice/transcribe", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "audio/wav" },
      body: audio,
    });
    const parsed: ErrorBody & { text?: string } = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(response.status, parsed);
    return { text: parsed.text ?? "" };
  },
  progress: () => request<Progress>("GET", "/progress"),
  path: () => request<{ languages: PathLanguage[] }>("GET", `/path${zoneQuery()}`),
  // Kept alive: the link into a game sets the day going and leaves the page.
  pathHistory: (month?: string) => {
    const zone = zoneQuery();
    return request<PathHistory>("GET", `/path/history${zone}${month ? `${zone ? "&" : "?"}month=${month}` : ""}`);
  },
  savePath: (patch: PathPatch) =>
    request<{ languages: PathLanguage[] }>("PUT", `/path${zoneQuery()}`, patch, { keepalive: true }),
  pathScene: (body: {
    lang: string;
    skill: string;
    lines: MentorTurn[];
    done: boolean[];
    secret?: number;
    answer?: number;
  }) => request<SceneTurn>("POST", "/path/scene", body),
  pathAdvice: (language: string) =>
    request<{ languages: PathLanguage[] }>("POST", `/path/advice${zoneQuery()}`, { lang: language }),
  climbTogether: () => request<{ companions: Companion[] }>("GET", "/path/together"),
  friendsToClimb: () => request<{ friends: (LearnerProfile & { id: number })[] }>("GET", "/path/together/friends"),
  answerClimb: (friendId: number, yes: boolean) =>
    request<{ companions: Companion[] }>("PUT", `/path/together/${friendId}`, { yes }),
  climbAlone: (friendId: number) => request<{ companions: Companion[] }>("DELETE", `/path/together/${friendId}`),
  climbLink: () => request<{ token: string }>("POST", "/path/together/link"),
  savePathWord: (language: string, text: string) =>
    request<{ entryId: number }>("POST", "/path/words", { lang: language, text }),
  saveTopics: (topics: string[]) => request<void>("PUT", "/path/topics", { topics }),
  choosePath: (on: boolean) => request<void>("PUT", "/path/choice", { on }),
  /** `answers`: one character for each question so far, or "new" from someone who only begins. */
  levelStep: (language: string, answers: string) =>
    request<LevelStep>("POST", "/path/level", { lang: language, answers }),
  // `seen`: the words this session already showed, so the server neither repeats one nor runs forever.
  reviewNext: (seen: readonly number[], deck: ReviewDeck = {}) => {
    const params = new URLSearchParams(zoneQuery());
    if (seen.length > 0) params.set("seen", seen.join(","));
    if (deck.dictionary) params.set("dictionary", String(deck.dictionary));
    if (deck.unlearnt) params.set("unlearnt", "1");
    if (deck.learnt) params.set("learnt", "1");
    if (deck.lang) params.set("lang", deck.lang);
    if (deck.day) params.set("day", deck.day);
    return request<ReviewState>("GET", `/review/next?${params}`);
  },
  reviewCard: (entryId: number) => request<ReviewState>("GET", `/review/card/${entryId}`),
  rate: (entryId: number, rating: Rating, seen: readonly number[], deck: ReviewDeck = {}) =>
    request<ReviewState>("POST", `/review/${entryId}${zoneQuery()}`, { rating, seen, ...deck }),
};
