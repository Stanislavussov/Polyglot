/**
 * Tests for notification scheduler — cron-based, timezone-aware delivery.
 */

import type { CardsDeckCard } from "@polyglot/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationUser, ReEngagementSendFn, SchedulerDeps, SendFn, SuggestedWord } from "./types.js";

// ─────────────────────────────────────────────
// Mock Temporal API (for Node < 26 environments)
// ─────────────────────────────────────────────

const mockTemporalNow = { hour: 8, minute: 0 };

vi.stubGlobal("Temporal", {
  Now: {
    zonedDateTimeISO: (tz?: string) => {
      // Mirror Temporal throwing on an invalid IANA zone (used to test the payload-hour fallback).
      if (tz === "Invalid/TZ") throw new Error("invalid timezone");
      return mockTemporalNow;
    },
  },
});

// ─────────────────────────────────────────────
// Mock logger (hoisted to avoid TDZ issues)
// ─────────────────────────────────────────────

const { mockLogger } = vi.hoisted(() => ({
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock("@polyglot/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@polyglot/core")>()),
  getLogger: vi.fn(() => mockLogger),
}));

// Mock node-cron
const { mockSchedule, mockStop } = vi.hoisted(() => ({
  mockSchedule: vi.fn(),
  mockStop: vi.fn(),
}));

vi.mock("node-cron", () => ({
  default: {
    schedule: mockSchedule.mockReturnValue({ stop: mockStop }),
  },
}));

import {
  buildNotificationPayload,
  checkAndSend,
  processLapsedUsers,
  startScheduler,
  stopScheduler,
} from "./scheduler.js";

// ─────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────

const mockUser: NotificationUser = {
  userId: 1,
  interfaceLang: "en",
  nativeLang: "en",
  learningLangs: ["cs", "de"],
  timezone: "Europe/Prague",
  notificationEnabled: true,
  notificationTimes: ["08:00"],
  notificationType: "srs",
  notificationContext: null,
  notificationBatchSize: 1,
  reengagementCount: 0,
};

const mockDictWord: SuggestedWord = {
  original: "house",
  emoji: "🏠",
  translations: { cs: "dům", de: "Haus" },
  source: "srs",
};

const mockT = vi.fn((key: string, _lang: string, _params?: Record<string, string>) => {
  const keys: Record<string, string> = {
    notifTitle: "Word of the day",
    notifWordFromDict: "From your dictionary",
    notifAiSuggested: "AI suggestion",
    notifTypeContextual: "AI + Context",
    notifContextualSentence: "Contextual sentence:",
    notifReEngagement: "It's been a while! Come back and the cards resume.",
  };
  return keys[key] ?? key;
});

function buildSchedulerDeps(overrides: Partial<SchedulerDeps> = {}): SchedulerDeps {
  return {
    getUsersForWindow: vi.fn().mockResolvedValue([mockUser]),
    getUsersForReEngagement: vi.fn().mockResolvedValue([]),
    recordReEngagement: vi.fn().mockResolvedValue(undefined),
    disableNotifications: vi.fn().mockResolvedValue(undefined),
    getSentWordsSince: vi.fn().mockResolvedValue([]),
    getSentWordsFromSourceSince: vi.fn().mockResolvedValue([]),
    getLastSentWord: vi.fn().mockResolvedValue(null),
    recordSentWord: vi.fn().mockResolvedValue(undefined),
    pickDictionaryWord: vi.fn().mockResolvedValue(mockDictWord),
    pickPresetWord: vi.fn().mockResolvedValue(null),
    pickPackWord: vi.fn().mockResolvedValue(null),
    pickContextualWord: vi.fn().mockResolvedValue(mockDictWord),
    pickExpression: vi.fn().mockResolvedValue(null),
    pickReviewDeck: vi.fn().mockResolvedValue([]),
    sendDictionaryEmptyPrompt: vi.fn().mockResolvedValue(undefined),
    t: mockT,
    schedule: { invalidate: vi.fn(), isAnyoneDue: vi.fn().mockResolvedValue(true) },
    ...overrides,
  };
}

// ─────────────────────────────────────────────
// Tests: buildNotificationPayload
// ─────────────────────────────────────────────

describe("buildNotificationPayload", () => {
  it("carries the picked word through unchanged", () => {
    const payload = buildNotificationPayload(mockUser, mockDictWord);

    expect(payload.hour).toBe(8);
    // Data only. Rendering — and the language order it is rendered in — belongs
    // to the channel adapter, which derives the order from the user's settings
    // at send time. See notification.formatter.test.ts for that guarantee.
    expect(payload.word).toEqual(mockDictWord);
  });

  it("derives the hour from the current local time", () => {
    mockTemporalNow.hour = 20;
    const payload = buildNotificationPayload(mockUser, mockDictWord);

    expect(payload.hour).toBe(20);
    mockTemporalNow.hour = 8;
  });

  it("defaults to hour 8 when the timezone is invalid", () => {
    const badUser = { ...mockUser, timezone: "Invalid/TZ" };
    const payload = buildNotificationPayload(badUser, mockDictWord);

    expect(payload.hour).toBe(8);
  });
});

// ─────────────────────────────────────────────
// Tests: checkAndSend
// ─────────────────────────────────────────────

describe("layered word selection", () => {
  let mockSendFn: SendFn;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSendFn = vi.fn().mockResolvedValue(undefined);
  });

  it("prefers the user's own dictionary and never reaches for a preset", async () => {
    const deps = buildSchedulerDeps();

    await checkAndSend(mockSendFn, deps);

    expect(deps.pickPresetWord).not.toHaveBeenCalled();
    expect(mockSendFn).toHaveBeenCalledWith(1, expect.objectContaining({ word: mockDictWord }));
  });

  it("calls a learner to study in place of the word, and sends the word when there is no call or it fails", async () => {
    const called = buildSchedulerDeps({ sendStudyCall: vi.fn().mockResolvedValue(true) });
    expect((await checkAndSend(mockSendFn, called)).sent).toBe(1);
    expect(mockSendFn).not.toHaveBeenCalled();
    expect(called.recordSentWord).not.toHaveBeenCalled();

    for (const sendStudyCall of [vi.fn().mockResolvedValue(false), vi.fn().mockRejectedValue(new Error("down"))]) {
      vi.mocked(mockSendFn).mockClear();
      expect((await checkAndSend(mockSendFn, buildSchedulerDeps({ sendStudyCall }))).sent).toBe(1);
      expect(mockSendFn).toHaveBeenCalledTimes(1);
    }
  });

  it("stops at a call refused by a user who blocked the bot", async () => {
    const deps = buildSchedulerDeps({
      sendStudyCall: vi.fn().mockRejectedValue(new Error("403")),
      isUserBlocked: () => true,
    });
    await checkAndSend(mockSendFn, deps);
    expect(mockSendFn).not.toHaveBeenCalled();
    expect(deps.disableNotifications).toHaveBeenCalledWith(1);
  });

  it("falls back to a curated preset when the dictionary has nothing to offer", async () => {
    const preset: SuggestedWord = {
      original: "Backpfeifengesicht",
      emoji: "🎯",
      translations: { ru: "лицо, просящее кирпича" },
      source: "preset",
    };
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue(preset),
    });

    const result = await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).toHaveBeenCalledWith(1, expect.objectContaining({ word: preset }));
    expect(deps.sendDictionaryEmptyPrompt).not.toHaveBeenCalled();
    expect(result.sent).toBe(1);
  });

  it("offers a pack word before a hook word once the dictionary is exhausted, de-duped over the pack's own history", async () => {
    const pack: SuggestedWord = {
      original: "Fernweh",
      emoji: "🧳",
      translations: { ru: "тяга к странствиям" },
      source: "pack",
    };
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPackWord: vi.fn().mockResolvedValue(pack),
      getSentWordsFromSourceSince: vi.fn(async (_userId: number, source: string) =>
        source === "pack" ? ["Regengeruch"] : [],
      ),
    });

    await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).toHaveBeenCalledWith(1, expect.objectContaining({ word: pack }));
    expect(deps.pickPresetWord).not.toHaveBeenCalled();
    expect(vi.mocked(deps.pickPackWord).mock.calls[0]?.[1]).toContain("Regengeruch");
    expect(deps.recordSentWord).toHaveBeenCalledWith(1, "Fernweh", "pack");
  });

  it("remembers presets far longer than dictionary words, and only presets", async () => {
    // The bug this closes: at one notification a day the 24-hour window holds a
    // single send, so the preset picker's queue came back around immediately and
    // the whole curated pool read as three words in the logs. The dictionary
    // window must stay short (a five-word dictionary has to keep cycling), so
    // the preset pool gets its own query over its own horizon.
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue({ ...mockDictWord, source: "preset" }),
      getSentWordsFromSourceSince: vi.fn(async (_userId: number, source: string) =>
        source === "preset" ? ["hangry", "cozy"] : [],
      ),
    });

    await checkAndSend(mockSendFn, deps);

    const [, , since] =
      vi.mocked(deps.getSentWordsFromSourceSince).mock.calls.find(([, source]) => source === "preset") ?? [];
    const daysBack = (Date.now() - (since as Date).getTime()) / (24 * 60 * 60 * 1000);
    expect(daysBack).toBeGreaterThanOrEqual(89);
    expect(vi.mocked(deps.pickPresetWord).mock.calls[0]?.[1]).toEqual(["hangry", "cozy"]);
  });

  it("leads the picker's list with the last sent word so staleness ranks correctly", async () => {
    // The pickers read this list as newest first; appending the last sent word
    // would rank it as the stalest and re-send it on the next restart.
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue({ ...mockDictWord, source: "preset" }),
      getSentWordsSince: vi.fn().mockResolvedValue(["older", "oldest"]),
      getLastSentWord: vi.fn().mockResolvedValue("newest"),
    });

    await checkAndSend(mockSendFn, deps);

    expect(vi.mocked(deps.pickPresetWord).mock.calls[0]?.[1]).toEqual(["newest", "older", "oldest"]);
  });

  it("shows the empty-dictionary prompt only when no layer can supply a word", async () => {
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue(null),
    });

    const result = await checkAndSend(mockSendFn, deps);

    expect(deps.sendDictionaryEmptyPrompt).toHaveBeenCalledWith(1, mockUser.interfaceLang);
    expect(mockSendFn).not.toHaveBeenCalled();
    expect(result.sent).toBe(0);
  });

  it("excludes the previous notification's word even after it aged out of the de-dup window", async () => {
    // A one-word dictionary would otherwise send that word every single time
    // once the rolling window rolled over.
    const deps = buildSchedulerDeps({
      getSentWordsSince: vi.fn().mockResolvedValue([]),
      getLastSentWord: vi.fn().mockResolvedValue("house"),
    });

    await checkAndSend(mockSendFn, deps);

    expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, ["house"]);
  });

  it("does not duplicate the last word when it is already inside the window", async () => {
    const deps = buildSchedulerDeps({
      getSentWordsSince: vi.fn().mockResolvedValue(["house"]),
      getLastSentWord: vi.fn().mockResolvedValue("house"),
    });

    await checkAndSend(mockSendFn, deps);

    expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, ["house"]);
  });

  it("still sends when the last-sent lookup fails, rather than dropping the notification", async () => {
    const deps = buildSchedulerDeps({
      getLastSentWord: vi.fn().mockRejectedValue(new Error("db down")),
    });

    const result = await checkAndSend(mockSendFn, deps);

    expect(result.sent).toBe(1);
  });

  it("records a preset send under its own source, so the layers stay distinguishable in history", async () => {
    const preset: SuggestedWord = {
      original: "sobremesa",
      emoji: "🎯",
      translations: { ru: "застольная беседа" },
      source: "preset",
    };
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue(preset),
    });

    await checkAndSend(mockSendFn, deps);

    expect(deps.recordSentWord).toHaveBeenCalledWith(1, "sobremesa", "preset");
  });
});

// ─────────────────────────────────────────────
// Tests: several cards per notification (Task 86)
// ─────────────────────────────────────────────

function deckCard(entryId: number, original: string): CardsDeckCard {
  return {
    translationId: entryId * 10,
    entryId,
    original,
    sourceLangId: 1,
    targetLangId: 2,
    inputType: "word",
    emoji: "📘",
    nativeMeaning: null,
    sourceUsage: null,
    text: `${original}-tr`,
    expressionType: null,
    equivalentNote: null,
    usageNote: null,
    connotationWarning: null,
    details: null,
    difficulty: null,
    srsEaseFactor: 2.5,
    srsInterval: 0,
    srsReviewCount: 0,
    ahead: false,
  };
}

describe("review deck notifications", () => {
  const batchUser: NotificationUser = { ...mockUser, notificationBatchSize: 3 };
  const deck = [deckCard(1, "pes"), deckCard(2, "kočka"), deckCard(3, "dům")];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends one notification carrying the whole deck when the user asked for several cards", async () => {
    const sendFn = vi.fn().mockResolvedValue(undefined);
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([batchUser]),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
    });

    const result = await checkAndSend(sendFn, deps);

    expect(result).toEqual({ sent: 1, errors: 0 });
    expect(sendFn).toHaveBeenCalledTimes(1);
    const payload = sendFn.mock.calls[0]![1];
    expect(payload.deck).toEqual(deck);
    expect(payload.word).toMatchObject({ original: "pes", entryId: 1, source: "srs" });
    expect(deps.pickDictionaryWord).not.toHaveBeenCalled();
  });

  it("records every card of the deck in the de-dup history, not only the one on screen", async () => {
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([batchUser]),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
    });

    await checkAndSend(vi.fn().mockResolvedValue(undefined), deps);

    const recorded = vi.mocked(deps.recordSentWord).mock.calls.map(([, original, source]) => [original, source]);
    // The card on screen goes in last, so "the last word sent" is the one the reader saw.
    expect(recorded).toEqual([
      ["dům", "srs"],
      ["kočka", "srs"],
      ["pes", "srs"],
    ]);
  });

  it("keeps a contextual subscriber on the sentences they asked for", async () => {
    const contextualUser: NotificationUser = {
      ...batchUser,
      notificationType: "contextual",
      notificationContext: "job interview",
    };
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([contextualUser]),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
    });

    await checkAndSend(vi.fn().mockResolvedValue(undefined), deps);

    expect(deps.pickReviewDeck).not.toHaveBeenCalled();
    expect(deps.pickContextualWord).toHaveBeenCalled();
  });

  it("keeps an expressions subscriber on expressions instead of a deck", async () => {
    const expressionsUser: NotificationUser = { ...batchUser, notificationType: "expressions" };
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([expressionsUser]),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
      pickExpression: vi.fn().mockResolvedValue({ ...mockDictWord, source: "expressions" }),
    });

    await checkAndSend(vi.fn().mockResolvedValue(undefined), deps);

    expect(deps.pickReviewDeck).not.toHaveBeenCalled();
    expect(deps.pickExpression).toHaveBeenCalled();
  });

  it("asks the deck picker for the user's size and skips the words sent recently", async () => {
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([batchUser]),
      getSentWordsSince: vi.fn().mockResolvedValue(["kůň"]),
      getLastSentWord: vi.fn().mockResolvedValue("myš"),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
    });

    await checkAndSend(vi.fn().mockResolvedValue(undefined), deps);

    expect(deps.pickReviewDeck).toHaveBeenCalledWith(batchUser.userId, 3, ["myš", "kůň"]);
  });

  it("sends a user on one card per notification a deck of one", async () => {
    const sendFn = vi.fn().mockResolvedValue(undefined);
    const deps = buildSchedulerDeps({ pickReviewDeck: vi.fn().mockResolvedValue([deck[0]]) });

    await checkAndSend(sendFn, deps);

    expect(deps.pickReviewDeck).toHaveBeenCalledWith(mockUser.userId, 1, []);
    expect(sendFn.mock.calls[0]![1].deck).toEqual([deck[0]]);
    expect(deps.pickDictionaryWord).not.toHaveBeenCalled();
  });

  it("falls back to the single-word layers when there is nothing to review", async () => {
    const sendFn = vi.fn().mockResolvedValue(undefined);
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([batchUser]),
      pickReviewDeck: vi.fn().mockResolvedValue([]),
    });

    await checkAndSend(sendFn, deps);

    expect(deps.pickDictionaryWord).toHaveBeenCalled();
    expect(sendFn.mock.calls[0]![1]).toEqual({ hour: 8, word: mockDictWord });
  });

  it("still sends one word to a lapsed user who asked for several cards", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const deps = buildSchedulerDeps({
      getUsersForReEngagement: vi.fn().mockResolvedValue([batchUser]),
      pickReviewDeck: vi.fn().mockResolvedValue(deck),
    });

    await processLapsedUsers(send, vi.fn().mockResolvedValue(undefined), deps);

    expect(deps.pickReviewDeck).not.toHaveBeenCalled();
    expect(send.mock.calls[0]![1].deck).toBeUndefined();
  });
});

/** The pauses between retries are seconds long: skipped, not sat through against the test's own time limit. */
async function skippingRetryPauses<T>(run: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  try {
    const running = run();
    await vi.runAllTimersAsync();
    return await running;
  } finally {
    vi.useRealTimers();
  }
}

describe("checkAndSend", () => {
  let mockSendFn: SendFn;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSendFn = vi.fn().mockResolvedValue(undefined);
  });

  it("sends notifications to eligible users", async () => {
    const deps = buildSchedulerDeps();
    const result = await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).toHaveBeenCalledOnce();
    expect(mockSendFn).toHaveBeenCalledWith(1, expect.objectContaining({ hour: 8 }));
    expect(result.sent).toBe(1);
    expect(result.errors).toBe(0);
  });

  it("handles multiple users", async () => {
    const user2: NotificationUser = {
      ...mockUser,
      userId: 2,
      interfaceLang: "ru",
      notificationTimes: ["20:00"],
      notificationContext: null,
    };
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([mockUser, user2]),
    });
    const result = await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).toHaveBeenCalledTimes(2);
    expect(result.sent).toBe(2);
  });

  it("returns zero sent when no users are eligible", async () => {
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([]),
    });
    const result = await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).not.toHaveBeenCalled();
    expect(result.sent).toBe(0);
    expect(result.errors).toBe(0);
  });

  it("logs and continues on send error", async () => {
    const failSend = vi.fn().mockRejectedValue(new Error("Telegram API error"));
    const user2: NotificationUser = {
      ...mockUser,
      userId: 2,
      interfaceLang: "ru",
      notificationTimes: ["20:00"],
      notificationContext: null,
    };
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockResolvedValue([mockUser, user2]),
    });

    const result = await skippingRetryPauses(() => checkAndSend(failSend, deps));

    expect(result.errors).toBe(2);
    expect(result.sent).toBe(0);
    expect(mockLogger.error).toHaveBeenCalled();
  });

  it("retries failed sends up to 3 times before giving up", async () => {
    const failSend = vi.fn().mockRejectedValue(new Error("Telegram API error"));
    const deps = buildSchedulerDeps();

    await skippingRetryPauses(() => checkAndSend(failSend, deps));

    expect(failSend).toHaveBeenCalledTimes(3);
    expect(mockLogger.warn).toHaveBeenCalledTimes(2);
  });

  it("succeeds on retry when transient error resolves", async () => {
    let callCount = 0;
    const transientFailSend = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount < 3) {
        throw new Error("Telegram API error");
      }
    });
    const deps = buildSchedulerDeps();

    const result = await skippingRetryPauses(() => checkAndSend(transientFailSend, deps));

    expect(transientFailSend).toHaveBeenCalledTimes(3);
    expect(result.sent).toBe(1);
    expect(result.errors).toBe(0);
  });

  it("disables notifications for a user who blocked the bot (403), without retrying", async () => {
    const blockedError = new Error("Forbidden: bot was blocked by the user");
    const failSend = vi.fn().mockRejectedValue(blockedError);
    const deps = buildSchedulerDeps({
      isUserBlocked: (err) => err === blockedError,
    });

    const result = await checkAndSend(failSend, deps);

    // A permanent 403 must not be retried...
    expect(failSend).toHaveBeenCalledTimes(1);
    // ...and the user is removed from the mailing list instead.
    expect(deps.disableNotifications).toHaveBeenCalledWith(1);
    expect(result.errors).toBe(1);
    expect(result.sent).toBe(0);
  });

  it("sends empty dictionary prompt when no word could be picked", async () => {
    const deps = buildSchedulerDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
    });

    const result = await checkAndSend(mockSendFn, deps);

    expect(mockSendFn).not.toHaveBeenCalled();
    expect(deps.sendDictionaryEmptyPrompt).toHaveBeenCalledWith(1, "en");
    expect(result.sent).toBe(0);
  });

  it("returns error when getUsersForWindow throws", async () => {
    const deps = buildSchedulerDeps({
      getUsersForWindow: vi.fn().mockRejectedValue(new Error("DB down")),
    });

    const result = await skippingRetryPauses(() => checkAndSend(mockSendFn, deps));

    expect(result.errors).toBe(1);
    expect(result.sent).toBe(0);
  });

  describe("word picking strategy", () => {
    it("uses pickDictionaryWord for all users", async () => {
      const deps = buildSchedulerDeps();

      await checkAndSend(mockSendFn, deps);

      expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, []);
    });

    it("passes words sent in the last 24h to the dictionary picker for de-dup", async () => {
      const deps = buildSchedulerDeps({
        getSentWordsSince: vi.fn().mockResolvedValue(["house", "car"]),
      });

      await checkAndSend(mockSendFn, deps);

      expect(deps.getSentWordsSince).toHaveBeenCalledWith(1, expect.any(Date));
      expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, ["house", "car"]);
    });

    // A19 — the type→picker registry routes each notification type without a switch.
    it("routes a contextual user to the contextual picker", async () => {
      const contextualUser: NotificationUser = {
        ...mockUser,
        notificationType: "contextual",
        notificationContext: "travel",
      };
      const deps = buildSchedulerDeps({
        getUsersForWindow: vi.fn().mockResolvedValue([contextualUser]),
      });

      await checkAndSend(mockSendFn, deps);

      expect(deps.pickContextualWord).toHaveBeenCalledWith(
        1,
        "travel",
        { nativeLang: "en", learningLangs: ["cs", "de"] },
        [],
      );
      expect(deps.pickDictionaryWord).not.toHaveBeenCalled();
    });

    it("routes an expressions user to the expression picker with the recent words", async () => {
      const expressionsUser: NotificationUser = { ...mockUser, notificationType: "expressions" };
      const expression: SuggestedWord = {
        original: "Be a goldfish",
        emoji: "💬",
        translations: {},
        source: "expressions",
      };
      const sendFn = vi.fn().mockResolvedValue(undefined);
      const deps = buildSchedulerDeps({
        getUsersForWindow: vi.fn().mockResolvedValue([expressionsUser]),
        getSentWordsSince: vi.fn().mockResolvedValue(["Carpe diem"]),
        pickExpression: vi.fn().mockResolvedValue(expression),
      });

      await checkAndSend(sendFn, deps);

      expect(deps.pickExpression).toHaveBeenCalledWith({ userId: 1, nativeLang: "en", learningLangs: ["cs", "de"] }, [
        "Carpe diem",
      ]);
      expect(deps.pickDictionaryWord).not.toHaveBeenCalled();
      expect(sendFn).toHaveBeenCalledWith(1, expect.objectContaining({ word: expression }));
      expect(deps.recordSentWord).toHaveBeenCalledWith(1, "Be a goldfish", "expressions");
    });

    it("falls back to a dictionary word when no expression could be generated", async () => {
      const expressionsUser: NotificationUser = { ...mockUser, notificationType: "expressions" };
      const deps = buildSchedulerDeps({ getUsersForWindow: vi.fn().mockResolvedValue([expressionsUser]) });

      await checkAndSend(mockSendFn, deps);

      expect(deps.pickExpression).toHaveBeenCalled();
      expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, []);
    });

    it("falls back to the dictionary picker for a contextual user with no context", async () => {
      const contextualUser: NotificationUser = {
        ...mockUser,
        notificationType: "contextual",
        notificationContext: null,
      };
      const deps = buildSchedulerDeps({
        getUsersForWindow: vi.fn().mockResolvedValue([contextualUser]),
      });

      await checkAndSend(mockSendFn, deps);

      expect(deps.pickDictionaryWord).toHaveBeenCalledWith(1, []);
      expect(deps.pickContextualWord).not.toHaveBeenCalled();
    });
  });
});

// ─────────────────────────────────────────────
// Tests: processLapsedUsers
// ─────────────────────────────────────────────

describe("processLapsedUsers", () => {
  let mockReEngagementSend: ReEngagementSendFn;
  let mockSend: SendFn;

  const lapsedDeps = (overrides: Partial<SchedulerDeps> = {}) =>
    buildSchedulerDeps({
      getUsersForReEngagement: vi.fn().mockResolvedValue([mockUser]),
      ...overrides,
    });

  beforeEach(() => {
    vi.clearAllMocks();
    mockReEngagementSend = vi.fn().mockResolvedValue(undefined);
    mockSend = vi.fn().mockResolvedValue(undefined);
  });

  it("sends a word card, not a text nudge, and never unsubscribes the user", async () => {
    const deps = lapsedDeps();

    const result = await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).toHaveBeenCalledWith(1, expect.objectContaining({ word: mockDictWord }));
    expect(mockReEngagementSend).not.toHaveBeenCalled();
    expect(deps.recordSentWord).toHaveBeenCalledWith(1, mockDictWord.original, "srs");
    expect(deps.recordReEngagement).toHaveBeenCalledWith(1);
    // The regression the whole feature exists for: going quiet must not switch
    // the subscription off, or the user drops out of the candidate query.
    expect(deps.disableNotifications).not.toHaveBeenCalled();
    expect(result).toEqual({ processed: 1, errors: 0 });
  });

  it("asks for the lapsed users due in the current UTC window, not a fixed midnight", async () => {
    const deps = lapsedDeps({ now: () => ({ hour: 19, minute: 30 }) });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(deps.getUsersForReEngagement).toHaveBeenCalledWith(19, 30);
  });

  it("de-dups against the full retained history, not the daily lane's 24-hour window", async () => {
    // At a five-day cadence a 24-hour window is always empty, so a short window
    // would mail the same few headwords forever. The ceiling is retention:
    // asking for more than notification_history keeps buys nothing.
    const deps = lapsedDeps();

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    const since = vi.mocked(deps.getSentWordsSince).mock.calls[0]?.[1] as Date;
    const daysBack = (Date.now() - since.getTime()) / (24 * 60 * 60 * 1000);
    expect(daysBack).toBeGreaterThanOrEqual(89);
  });

  it("leads with a pack word, ahead of the dictionary the user walked away from", async () => {
    const pack: SuggestedWord = {
      original: "Fernweh",
      emoji: "🧳",
      translations: { ru: "тяга к странствиям" },
      source: "pack",
    };
    const deps = lapsedDeps({
      pickPackWord: vi.fn().mockResolvedValue(pack),
      getSentWordsSince: vi.fn().mockResolvedValue(["Regengeruch"]),
    });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).toHaveBeenCalledWith(1, expect.objectContaining({ word: pack }));
    expect(deps.pickDictionaryWord).not.toHaveBeenCalled();
    expect(vi.mocked(deps.pickPackWord).mock.calls[0]?.[1]).toEqual(["Regengeruch"]);
    expect(deps.recordSentWord).toHaveBeenCalledWith(1, "Fernweh", "pack");
  });

  it("goes back to the user's own dictionary once the packs have nothing new", async () => {
    const deps = lapsedDeps({ pickPackWord: vi.fn().mockResolvedValue(null) });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).toHaveBeenCalledWith(1, expect.objectContaining({ word: mockDictWord }));
  });

  it("falls back to the curated presets when the dictionary has nothing", async () => {
    const preset: SuggestedWord = { ...mockDictWord, original: "serendipity", source: "preset" };
    const deps = lapsedDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue(preset),
    });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).toHaveBeenCalledWith(1, expect.objectContaining({ word: preset }));
    expect(deps.recordSentWord).toHaveBeenCalledWith(1, "serendipity", "preset");
  });

  it("hands the picker the last sent word first so the restart cannot repeat it", async () => {
    // The cycle restart itself lives in the picker, which serves the stalest
    // word rather than nothing. It ranks by position, so the freshest word has
    // to lead the list or the restart would re-send the previous card.
    const preset: SuggestedWord = { ...mockDictWord, original: "serendipity", source: "preset" };
    const pickPresetWord = vi.fn().mockResolvedValue(preset);
    const deps = lapsedDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord,
      getSentWordsSince: vi.fn().mockResolvedValue(["hangry", "cozy"]),
      getLastSentWord: vi.fn().mockResolvedValue("cozy"),
    });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(pickPresetWord).toHaveBeenCalledTimes(1);
    expect(pickPresetWord.mock.calls[0]?.[1]).toEqual(["cozy", "hangry"]);
    expect(mockSend).toHaveBeenCalledWith(1, expect.objectContaining({ word: preset }));
  });

  it("keeps going with no cap, however deep into the episode the user is", async () => {
    const longGone: NotificationUser = { ...mockUser, reengagementCount: 40 };
    const deps = lapsedDeps({ getUsersForReEngagement: vi.fn().mockResolvedValue([longGone]) });

    const result = await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).toHaveBeenCalledOnce();
    expect(result.processed).toBe(1);
  });

  it("sends a plain invitation when no source can supply a word at all", async () => {
    const deps = lapsedDeps({
      pickDictionaryWord: vi.fn().mockResolvedValue(null),
      pickPresetWord: vi.fn().mockResolvedValue(null),
    });

    await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).not.toHaveBeenCalled();
    expect(mockReEngagementSend).toHaveBeenCalledWith(1, "It's been a while! Come back and the cards resume.");
    expect(deps.recordReEngagement).toHaveBeenCalledWith(1);
  });

  it("returns zero when nobody is due a card", async () => {
    const deps = buildSchedulerDeps();

    const result = await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(mockSend).not.toHaveBeenCalled();
    expect(result.processed).toBe(0);
  });

  it("leaves the card unrecorded on a transient send failure, so it retries", async () => {
    const deps = lapsedDeps();
    const failSend = vi.fn().mockRejectedValue(new Error("Telegram error"));

    const result = await skippingRetryPauses(() => processLapsedUsers(failSend, mockReEngagementSend, deps));

    expect(deps.recordReEngagement).not.toHaveBeenCalled();
    expect(deps.disableNotifications).not.toHaveBeenCalled();
    expect(result).toEqual({ processed: 0, errors: 1 });
  });

  it("unsubscribes a lapsed user who has blocked the bot", async () => {
    // Without this the cadence has no end condition: a blocked chat would be
    // retried every five days forever.
    const blocked = new Error("Forbidden: bot was blocked by the user");
    const deps = lapsedDeps({ isUserBlocked: (err: unknown) => err === blocked });

    const result = await processLapsedUsers(vi.fn().mockRejectedValue(blocked), mockReEngagementSend, deps);

    expect(deps.disableNotifications).toHaveBeenCalledWith(1);
    expect(deps.recordReEngagement).not.toHaveBeenCalled();
    expect(result.errors).toBe(1);
  });

  it("returns error when the candidate query throws", async () => {
    const deps = lapsedDeps({ getUsersForReEngagement: vi.fn().mockRejectedValue(new Error("DB error")) });

    const result = await processLapsedUsers(mockSend, mockReEngagementSend, deps);

    expect(result).toEqual({ processed: 0, errors: 1 });
  });
});

// ─────────────────────────────────────────────
// Tests: startScheduler / stopScheduler
// ─────────────────────────────────────────────

describe("startScheduler / stopScheduler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset internal state by stopping any existing scheduler
    stopScheduler();
  });

  afterEach(() => {
    stopScheduler();
  });

  it("registers a cron job with hourly schedule", () => {
    const sendFn = vi.fn();
    const reEngagementSendFn = vi.fn();
    const deps = buildSchedulerDeps();

    startScheduler(sendFn, reEngagementSendFn, deps);

    expect(mockSchedule).toHaveBeenCalledWith("*/30 * * * *", expect.any(Function));
  });

  /** Runs the registered cron callback as if the UTC clock showed this time. */
  async function tickAt(hour: number, minute: number, deps: SchedulerDeps): Promise<void> {
    startScheduler(vi.fn(), vi.fn(), deps);
    const tick = mockSchedule.mock.calls.at(-1)?.[1] as () => Promise<void>;
    const before = { ...mockTemporalNow };
    Object.assign(mockTemporalNow, { hour, minute });
    try {
      await tick();
    } finally {
      Object.assign(mockTemporalNow, before);
    }
  }

  const idleSchedule = () => ({ invalidate: vi.fn(), isAnyoneDue: vi.fn().mockResolvedValue(false) });

  it("leaves the database alone when nobody is due", async () => {
    const deps = buildSchedulerDeps({
      schedule: idleSchedule(),
      whileDatabaseAwake: vi.fn(),
      processSubscriptionRenewals: vi.fn(),
    });

    await tickAt(14, 30, deps);

    expect(deps.schedule.isAnyoneDue).toHaveBeenCalledWith(14, 30);
    expect(deps.getUsersForWindow).not.toHaveBeenCalled();
    expect(deps.getUsersForReEngagement).not.toHaveBeenCalled();
    expect(deps.whileDatabaseAwake).not.toHaveBeenCalled();
    expect(deps.processSubscriptionRenewals).not.toHaveBeenCalled();
  });

  it("delivers and runs the other sweeps when someone is due", async () => {
    const deps = buildSchedulerDeps({ whileDatabaseAwake: vi.fn().mockResolvedValue(undefined) });

    await tickAt(8, 0, deps);

    expect(deps.getUsersForWindow).toHaveBeenCalledWith(8, 0);
    expect(deps.whileDatabaseAwake).toHaveBeenCalledTimes(1);
  });

  it("still serves lapsed subscribers when no active one is due", async () => {
    const deps = buildSchedulerDeps({ schedule: idleSchedule() });

    await tickAt(7, 0, deps);

    expect(deps.getUsersForReEngagement).toHaveBeenCalledWith(7, 0);
  });

  it("renews subscriptions at midnight and rereads the schedule, whatever the copy says", async () => {
    const deps = buildSchedulerDeps({
      schedule: idleSchedule(),
      processSubscriptionRenewals: vi.fn().mockResolvedValue({ renewed: 0, expired: 0 }),
    });

    await tickAt(0, 0, deps);

    expect(deps.schedule.invalidate).toHaveBeenCalledTimes(1);
    expect(deps.processSubscriptionRenewals).toHaveBeenCalledTimes(1);
  });

  it("does not register duplicate cron jobs", () => {
    const sendFn = vi.fn();
    const reEngagementSendFn = vi.fn();
    const deps = buildSchedulerDeps();

    startScheduler(sendFn, reEngagementSendFn, deps);
    startScheduler(sendFn, reEngagementSendFn, deps);

    // First call creates the cron, second is ignored
    expect(mockSchedule).toHaveBeenCalledTimes(1);
    expect(mockLogger.warn).toHaveBeenCalledWith(expect.anything(), expect.stringContaining("already running"));
  });

  it("stopScheduler stops the cron task", () => {
    const sendFn = vi.fn();
    const reEngagementSendFn = vi.fn();
    const deps = buildSchedulerDeps();

    startScheduler(sendFn, reEngagementSendFn, deps);
    stopScheduler();

    expect(mockStop).toHaveBeenCalledOnce();
    expect(mockLogger.info).toHaveBeenCalledWith(expect.anything(), "Notification scheduler stopped");
  });

  it("stopScheduler is safe to call when not running", () => {
    expect(() => stopScheduler()).not.toThrow();
  });
});
