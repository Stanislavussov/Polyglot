import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import { ApiError, type ErrorBody } from "../lib/api-error";
import { browserZone } from "../lib/browser-zone";
import type {
  AskFriendOutcome,
  AudioAccess,
  CardDetailsPart,
  CardFrontFields,
  Companion,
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
  TelegramLoginUser,
  TemplateFields,
  TemplateState,
  TestAccount,
  TranslateAnswer,
  TranslateResult,
  WelcomeEnding,
  WordHistory,
  WordOfDay,
} from "../lib/types";
import type { ReviewDeck, Server } from "./ports";

// Every request of the site but those of the learning pages (`learn-api.ts`) and of talking (`talk-api.ts`): its address,
// what goes out and what comes back. How it travels is the app's own (`Server`).

type TranslateLine =
  | { type: "preview"; card: TranslateResult }
  | { type: "done"; card: TranslateResult }
  | { type: "error"; status: number; body: ErrorBody };

export function zoneQuery(): string {
  const zone = browserZone();
  return zone ? `?tz=${encodeURIComponent(zone)}` : "";
}

export function createApi(server: Server) {
  return {
    authConfig: () =>
      server.request<{
        botId: number;
        botLoginUrl: string;
        devLogin: boolean;
        googleClientId: string | null;
        passkey: boolean;
      }>("GET", "/auth/config"),
    loginWithGoogle: (credential: string) => server.request<Me>("POST", "/auth/google", { credential }),
    signInMethods: () => server.request<{ methods: string[] }>("GET", "/auth/methods"),
    linkTelegram: (user: TelegramLoginUser) =>
      server.request<{ methods: string[] }>("POST", "/auth/link/telegram", user),
    linkGoogle: (credential: string) =>
      server.request<{ methods: string[] }>("POST", "/auth/link/google", { credential }),
    passkeyRequest: () => server.request<PublicKeyCredentialRequestOptionsJSON>("POST", "/auth/passkey/request"),
    loginWithPasskey: (answer: AuthenticationResponseJSON) => server.request<Me>("POST", "/auth/passkey", answer),
    newPasskeyRequest: () =>
      server.request<PublicKeyCredentialCreationOptionsJSON>("POST", "/auth/passkey/new/request"),
    signUpWithPasskey: (answer: RegistrationResponseJSON) => server.request<Me>("POST", "/auth/passkey/new", answer),
    linkPasskeyRequest: () =>
      server.request<PublicKeyCredentialCreationOptionsJSON>("POST", "/auth/link/passkey/request"),
    linkPasskey: (answer: RegistrationResponseJSON) =>
      server.request<{ methods: string[] }>("POST", "/auth/link/passkey", answer),
    extensions: () => server.request<{ items: ExtensionConnection[] }>("GET", "/extensions"),
    extensionCode: (challenge: string) => server.request<{ code: string }>("POST", "/extensions/code", { challenge }),
    disconnectExtension: (id: number) => server.request<void>("DELETE", `/extensions/${id}`),
    extensionHistory: (before?: number) =>
      server.request<ExtensionHistoryPage>("GET", `/extensions/history${before ? `?before=${before}` : ""}`),
    forgetExtensionWord: (id: number) => server.request<void>("DELETE", `/extensions/history/${id}`),
    clearExtensionHistory: () => server.request<void>("DELETE", "/extensions/history"),
    lookupSections: () => server.request<LookupSections>("GET", "/extensions/sections"),
    saveLookupSections: (sections: LookupSections["sections"]) =>
      server.request<LookupSections>("PUT", "/extensions/sections", { sections }),
    devLogin: () => server.request<Me>("POST", "/auth/dev"),
    /** `me` is null until the learner confirms in the bot. */
    claimBotSignIn: (secret: string) => server.request<{ me: Me | null }>("POST", "/auth/telegram/claim", { secret }),
    loginWithTelegram: (user: TelegramLoginUser) => server.request<Me>("POST", "/auth/telegram", user),
    testAccounts: () => server.request<{ items: TestAccount[] }>("GET", "/test-accounts"),
    createTestAccount: () => server.request<{ id: number }>("POST", "/test-accounts"),
    openTestAccount: (id: number) => server.request<{ id: number }>("POST", `/test-accounts/${id}/open`),
    deleteTestAccount: (id: number) => server.request<void>("DELETE", `/test-accounts/${id}`),
    /** `leaves`: whose session this browser had: the admin's own, another test account's, or neither. */
    openTestLink: (token: string) =>
      server.request<{ id: number; leaves: "admin" | "test" | "other" }>("POST", "/auth/test-link", { token }),
    leaveTestAccount: () => server.request<{ id: number }>("POST", "/test-accounts/leave"),
    logout: () => server.request<void>("POST", "/auth/logout"),
    saveProfile: (profile: LearnerProfile) => server.request<LearnerProfile>("PATCH", "/profile", profile),
    rewards: () => server.request<Rewards>("GET", "/rewards"),
    rewardsSeen: () => server.request<void>("POST", "/rewards/seen"),
    friends: () => server.request<{ items: FriendInList[] }>("GET", "/friends"),
    friendCounts: () =>
      server.request<
        Pick<Me, "friendRequests" | "newWords" | "newReactions" | "dictionaryInvites" | "climbAsks" | "newRewards">
      >("GET", "/friends/counts"),
    askFriend: (nickname: string) =>
      server.request<{ outcome: AskFriendOutcome; items: FriendInList[] }>("POST", "/friends", { nickname }),
    answerFriend: (id: number, accept: boolean) =>
      server.request<{ items: FriendInList[] }>("POST", `/friends/${id}/answer`, { accept }),
    removeFriend: (id: number) => server.request<{ items: FriendInList[] }>("DELETE", `/friends/${id}`),
    friendCard: (id: number) => server.request<FriendCard>("GET", `/friends/${id}`),
    showProgress: (shown: boolean) => server.request<{ shown: boolean }>("PUT", "/profile/shows-progress", { shown }),
    friendWords: (id: number, before?: number) =>
      server.request<WordHistory>("GET", `/friends/${id}/words${before ? `?before=${before}` : ""}`),
    sendWord: (id: number, word: ShareableWord) => server.request<HistoryWord>("POST", `/friends/${id}/words`, word),
    seenWords: (id: number) =>
      server.request<Pick<Me, "newWords" | "newReactions">>("POST", `/friends/${id}/words/seen`),
    reactToWord: (id: number, wordId: number, reaction: string | null) =>
      server.request<void>("PATCH", `/friends/${id}/words/${wordId}`, { reaction }),
    saveFriendWord: (id: number, wordId: number) =>
      server.request<{ entryId: number }>("POST", `/friends/${id}/words/${wordId}/save`),
    friendInvite: () => server.request<{ token: string }>("POST", "/friends/invite"),
    wordLink: (word: ShareableWord) =>
      server.request<{ token: string; word: LinkWord }>("POST", "/friends/invite/word", word),
    openFriendInvite: (token: string) => server.request<FriendInviteAnswer>("POST", "/friends/invite/open", { token }),
    acceptFriendInvite: (token: string) =>
      server.request<FriendInviteAnswer>("POST", "/friends/invite/accept", { token }),
    // The zone tells the server when the morning comes for a learner who never set one.
    me: () => server.request<Me>("GET", `/me${zoneQuery()}`),
    settings: () => server.request<Settings>("GET", "/settings"),
    updateSettings: (patch: SettingsPatch) => server.request<Settings>("PATCH", "/settings", patch),
    updateNotifications: (patch: NotificationPatch) =>
      server.request<Settings>("PATCH", "/settings/notifications", patch),
    pushSubscribe: (body: PushSubscriptionBody) => server.request<Settings>("POST", "/push/subscribe", body),
    pushUnsubscribe: (endpoint: string) => server.request<Settings>("POST", "/push/unsubscribe", { endpoint }),
    cardFront: () => server.request<CardFrontFields>("GET", "/settings/card"),
    setCardFront: (field: keyof CardFrontFields, enabled: boolean) =>
      server.request<CardFrontFields>("PATCH", "/settings/card", { field, enabled }),
    template: () => server.request<TemplateState>("GET", "/template"),
    saveTemplate: (fields: TemplateFields) => server.request<TemplateState>("PUT", "/template", { fields }),
    resetTemplate: () => server.request<TemplateState>("DELETE", "/template"),
    previewTemplate: (fields: TemplateFields) =>
      server.request<TranslateResult>("POST", "/template/preview", { fields }),
    plan: () => server.request<PlanInfo>("GET", "/plan"),
    /** `offer`: for the lower price that was shown; refused once it is over. */
    checkout: (plan: string, offer = false) =>
      server.request<{ url: string }>("POST", "/plan/checkout", { plan, offer }),
    setRenewal: (on: boolean) => server.request<{ renews: boolean }>("POST", "/plan/renewal", { on }),
    settlePayment: (chargeId: string) =>
      server.request<{ outcome: SettleOutcome }>("POST", "/plan/settle", { chargeId }),
    checkPromo: (code: string) => server.request<PromoAnswer>("POST", "/promo/check", { code }),
    activatePromo: (code: string) => server.request<PromoAnswer>("POST", "/promo/activate", { code }),
    report: (report: IssueReport) => server.request<void>("POST", "/report", report),
    dictionaries: () => server.request<{ items: Dictionary[] }>("GET", "/dictionaries"),
    createDictionary: (name: string, icon: string | null) =>
      server.request<Dictionary>("POST", "/dictionaries", { name, icon }),
    setDictionaryIcon: (id: number, icon: string | null) =>
      server.request<Dictionary>("PATCH", `/dictionaries/${id}/icon`, { icon }),
    renameDictionary: (id: number, name: string) =>
      server.request<Dictionary>("PATCH", `/dictionaries/${id}`, { name }),
    dictionaryPeople: (id: number) => server.request<DictionaryPeople>("GET", `/dictionaries/${id}/people`),
    inviteToDictionary: (id: number, friendId: number) =>
      server.request<DictionaryPeople>("POST", `/dictionaries/${id}/people`, { friendId }),
    removeFromDictionary: (id: number, personId: number) =>
      server.request<DictionaryPeople>("DELETE", `/dictionaries/${id}/people/${personId}`),
    createSharedDictionary: (friendId: number, name: string, icon: string | null) =>
      server.request<{ dictionaryId: number }>("POST", `/friends/${friendId}/dictionaries`, { name, icon }),
    dictionaryInvitations: () => server.request<{ items: DictionaryInvitation[] }>("GET", "/dictionary-invitations"),
    answerDictionaryInvitation: (sharedId: number, accept: boolean) =>
      server.request<{ dictionaryId: number | null }>("POST", `/dictionary-invitations/${sharedId}`, { accept }),
    deleteDictionary: (id: number) => server.request<void>("DELETE", `/dictionaries/${id}`),
    /** Into another dictionary; with `from`, out of that one too (move). */
    placeEntry: (entryId: number, to: number, from?: number) =>
      server.request<Dictionary & { full: boolean }>("POST", `/dictionary/${entryId}/dictionaries`, { to, from }),
    /** Links words to a dictionary; they stay where they were. */
    addWords: (dictionaryId: number, entryIds: number[]) =>
      server.request<{ added: number; full: boolean }>("POST", `/dictionaries/${dictionaryId}/entries`, { entryIds }),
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
      return server.request<DictionaryPage>("GET", `/dictionary?${params}`);
    },
    loaderPhrases: (kind: "translate") => server.request<LoaderPhrases>("GET", `/loader/${kind}`),
    translate: (text: string, answer: TranslateAnswer = {}) =>
      server.request<TranslateResult>("POST", "/translate", { text, ...answer }),
    /**
     * The same card, read as it settles: `onPreview` gets each partial card, the promise the final one. A server that
     * answers in one piece is read as before.
     */
    translateProgressive: async (
      text: string,
      answer: TranslateAnswer,
      onPreview: (card: TranslateResult) => void,
      signal?: AbortSignal,
    ): Promise<TranslateResult> => {
      // A holder, not a `let`: TypeScript does not see the callback assign it.
      const settled: { card: TranslateResult | null } = { card: null };
      const whole = await server.stream<TranslateLine, TranslateResult>(
        "/translate",
        // To have whole cards again, drop `lazyDetails` here and in use-word-explore.ts.
        { text, ...answer, lazyDetails: true },
        (line) => {
          if (line.type === "preview") onPreview(line.card);
          else if (line.type === "done") settled.card = line.card;
          else throw new ApiError(line.status, line.body);
          return settled.card !== null;
        },
        { signal, signsIn: true },
      );
      const card = whole ?? settled.card;
      if (!card) throw new ApiError(500, {});
      return card;
    },
    photoWords: (jpeg: Blob) => server.upload<PhotoWordsResult>("/photo/words", "image/jpeg", jpeg),
    /** `from`: the language the learner named; null lets the server find it out. */
    photoTranslate: (jpeg: Blob, from: string | null) =>
      server.upload<PhotoTranslation>(`/photo/translate${from ? `?from=${from}` : ""}`, "image/jpeg", jpeg),
    photoLookup: (text: string, sourceLang: string) =>
      server.request<{ text: string; sourceLang: string; translation: string }>("POST", "/photo/lookup", {
        text,
        sourceLang,
      }),
    photoSave: (text: string, sourceLang: string) =>
      // Kept alive: the learner was told "saved" and may leave the page the next moment.
      server.request<{ entryId: number }>("POST", "/photo/save", { text, sourceLang }, { keepalive: true }),
    etymology: (card: { original: string; sourceLang: string; inputType: "word" | "phrase" }) =>
      server.request<{ etymology: string }>("POST", "/translate/etymology", card),
    /** One folded part of a shown card, asked with the signed card itself. */
    cardDetails: (token: string, part: string) =>
      server.request<CardDetailsPart>("POST", "/translate/details", { token, part }),
    mentor: (body: {
      card: TranslateResult;
      question?: string;
      explain?: boolean;
      etymology?: string;
      history: MentorTurn[];
    }) => server.request<{ question: string; answer: string }>("POST", "/mentor", body),
    setDifficulty: (entryId: number, difficulty: "hard" | "normal" | "easy") =>
      server.request<void>("PUT", `/dictionary/${entryId}/difficulty`, { difficulty }),
    entryEtymology: (entryId: number) =>
      server.request<{ etymology: string }>("POST", `/dictionary/${entryId}/etymology`),
    entryMentor: (entryId: number, body: { question?: string; history: MentorTurn[] }) =>
      server.request<{ question: string; answer: string }>("POST", `/dictionary/${entryId}/mentor`, body),
    entry: (entryId: number) => server.request<EntryDetail>("GET", `/dictionary/${entryId}`),
    // With a dictionary, a word kept in another one only leaves this list (the bot's dictionary delete).
    saveTranslation: (token: string) =>
      // Kept alive: the card already shows "saved" and the learner may leave the page. Browsers refuse such a body over 64 KB.
      server.request<{ entryId: number }>("POST", "/translate/save", { token }, { keepalive: token.length < 30_000 }),
    removeEntry: (entryId: number, dictionary?: number) =>
      server.request<void>("DELETE", `/dictionary/${entryId}${dictionary ? `?dictionary=${dictionary}` : ""}`),
    restoreEntry: (entryId: number, dictionary?: number) =>
      server.request<void>("POST", `/dictionary/${entryId}/restore${dictionary ? `?dictionary=${dictionary}` : ""}`),
    /** The spoken word as audio bytes; the server picks the text from the saved entry. */
    audio: (entryId: number, lang: string): Promise<Blob> =>
      server.sound(`/dictionary/${entryId}/audio/${encodeURIComponent(lang)}`),
    /** A word picker item, spoken before it is saved; the server reads the word from the stored item. */
    pickAudio: (itemId: number): Promise<Blob> => server.sound(`/word-picker/items/${itemId}/audio`),
    /** A ready-made word of the word game; the server takes its text from the set. */
    starterAudio: (id: string, language: string): Promise<Blob> =>
      server.sound(`/games/snake/starters/audio?${new URLSearchParams({ id, language })}`),
    /** A sentence of a riddle in "Crack the code" or a word of its lock; the server takes the text from the game's books. */
    lockAudio: (id: string): Promise<Blob> => server.sound(`/games/lock/audio?${new URLSearchParams({ id })}`),
    wordOfDay: () => server.request<{ word: WordOfDay | null }>("GET", "/word-of-day"),
    saveWordOfDay: (id: number, language: string) =>
      server.request<{ entryId: number }>("POST", `/word-of-day/${id}/save`, { language }),
    /** The word of the day before it is saved; the server takes its text from the table. */
    wordOfDayAudio: (id: number, language: string): Promise<Blob> =>
      server.sound(`/word-of-day/${id}/audio?${new URLSearchParams({ language })}`),
    /** A fresh translation, spoken before it is saved; the signed card names the words. */
    translateAudio: (token: string, lang: string): Promise<Blob> => server.sound("/translate/audio", { token, lang }),
    /** An expression from the feed, which is stored nowhere; the signed token names its text. */
    expressionAudio: (token: string): Promise<Blob> => server.sound("/expressions/audio", { token }),
    onboarding: () => server.request<{ onboarded: boolean; step: number }>("GET", "/onboarding"),
    firstWords: () => server.request<{ words: FirstWords | null; audio: AudioAccess }>("GET", "/onboarding/words"),
    saveFirstWord: (id: string, language: string) =>
      server.request<{ entryId: number }>("POST", "/onboarding/words", { id, language }),
    onboardingStep: (step: "native" | "languages" | "demo") =>
      server.request<void>("POST", "/onboarding/step", { step }),
    completeOnboarding: (quick = false) => server.request<WelcomeEnding>("POST", "/onboarding/complete", { quick }),
    /** The bot's voice message: the server transcribes a WAV recording with the same model and gate. */
    transcribe: async (audio: Blob): Promise<{ text: string }> => {
      const { text } = await server.upload<{ text?: string }>("/voice/transcribe", "audio/wav", audio);
      return { text: text ?? "" };
    },
    progress: () => server.request<Progress>("GET", "/progress"),
    path: () => server.request<{ languages: PathLanguage[] }>("GET", `/path${zoneQuery()}`),
    // Kept alive: the link into a game sets the day going and leaves the page.
    savePath: (patch: PathPatch) =>
      server.request<{ languages: PathLanguage[] }>("PUT", `/path${zoneQuery()}`, patch, { keepalive: true }),
    pathScene: (body: { lang: string; skill: string; lines: MentorTurn[]; done: boolean[] }) =>
      server.request<SceneTurn>("POST", "/path/scene", body),
    pathAdvice: (language: string) =>
      server.request<{ languages: PathLanguage[] }>("POST", `/path/advice${zoneQuery()}`, { lang: language }),
    pathHistory: (month?: string) => {
      const query = new URLSearchParams(zoneQuery());
      if (month) query.set("month", month);
      return server.request<PathHistory>("GET", `/path/history?${query}`);
    },
    climbTogether: () => server.request<{ companions: Companion[] }>("GET", "/path/together"),
    friendsToClimb: () =>
      server.request<{ friends: (LearnerProfile & { id: number })[] }>("GET", "/path/together/friends"),
    answerClimb: (friendId: number, yes: boolean) =>
      server.request<{ companions: Companion[] }>("PUT", `/path/together/${friendId}`, { yes }),
    climbAlone: (friendId: number) =>
      server.request<{ companions: Companion[] }>("DELETE", `/path/together/${friendId}`),
    climbLink: () => server.request<{ token: string }>("POST", "/path/together/link"),
    savePathWord: (language: string, text: string) =>
      server.request<{ entryId: number }>("POST", "/path/words", { lang: language, text }),
    saveTopics: (topics: string[]) => server.request<void>("PUT", "/path/topics", { topics }),
    choosePath: (on: boolean) => server.request<void>("PUT", "/path/choice", { on }),
    /** `answers`: one character for each question so far, or "new" from someone who only begins. */
    levelStep: (language: string, answers: string) =>
      server.request<LevelStep>("POST", "/path/level", { lang: language, answers }),
    // `seen`: the words this session already showed, so the server neither repeats one nor runs forever.
    reviewNext: (seen: readonly number[], deck: ReviewDeck = {}) => {
      const params = new URLSearchParams(zoneQuery());
      if (seen.length > 0) params.set("seen", seen.join(","));
      if (deck.dictionary) params.set("dictionary", String(deck.dictionary));
      if (deck.unlearnt) params.set("unlearnt", "1");
      if (deck.learnt) params.set("learnt", "1");
      if (deck.lang) params.set("lang", deck.lang);
      if (deck.day) params.set("day", deck.day);
      return server.request<ReviewState>("GET", `/review/next?${params}`);
    },
    reviewCard: (entryId: number) => server.request<ReviewState>("GET", `/review/card/${entryId}`),
    rate: (entryId: number, rating: Rating, seen: readonly number[], deck: ReviewDeck = {}) =>
      server.request<ReviewState>("POST", `/review/${entryId}${zoneQuery()}`, { rating, seen, ...deck }),
  };
}

/** One that the server refused fails with `ApiError`. A screen names the few it asks for: `Pick<Api, "entry">`. */
export type Api = ReturnType<typeof createApi>;
