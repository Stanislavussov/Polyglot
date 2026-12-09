/**
 * Tests for settings scene and helper handlers.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

// Define mocks at top level using vi.hoisted
const { mockLogger, mockUserRepository, mockLanguageCache, mockTranslationRequestRepository } = vi.hoisted(() => {
  const mockUR = {
    getSettings: vi.fn(),
    updateNativeLang: vi.fn().mockResolvedValue({}),
    updateLearningLangs: vi.fn().mockResolvedValue({}),
    updateInterfaceLang: vi.fn().mockResolvedValue({}),
    setLanguageLevel: vi.fn().mockResolvedValue(undefined),
  };
  const mockLC = {
    getSupportedLangs: vi.fn(() => [{ code: "en" }, { code: "ru" }, { code: "cs" }, { code: "de" }]),
    getLangDisplay: vi.fn((code: string) => {
      const map: Record<string, string> = {
        en: "🇬🇧 English",
        ru: "🇷🇺 Русский",
        cs: "🇨🇿 Čeština",
        de: "🇩🇪 Deutsch",
      };
      return map[code] ?? code;
    }),
  };
  return {
    mockLogger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    mockUserRepository: mockUR,
    mockLanguageCache: mockLC,
    mockTranslationRequestRepository: {
      getUserCreditsInWindow: vi.fn().mockResolvedValue(10),
    },
  };
});

vi.mock("@polyglot/core", async () => {
  const actual = await vi.importActual<typeof import("@polyglot/core")>("@polyglot/core");
  return {
    ...actual,
    // buildSettingsText/formatNotificationTimes call the real core getLangDisplay
    // directly (pure registry lookup, no ctx.services) — override it here so the
    // test doesn't depend on initLanguageRegistry having real language rows.
    getLangDisplay: mockLanguageCache.getLangDisplay,
  };
});

vi.mock("@polyglot/infra", () => ({
  logger: mockLogger,
  loadConfig: () => ({ AI_MODEL: "test-model", BOT_TOKEN: "test" }),
}));

vi.mock("../commands/commands.js", () => ({
  setUserCommands: vi.fn().mockResolvedValue(undefined),
}));

import { DEFAULT_CARD_FRONT_FIELDS } from "@polyglot/core";
import type { InlineKeyboard } from "grammy";
import { setUserCommands } from "../commands/commands.js";
import {
  handleSetBackCallback,
  handleSetCloseCallback,
  handleSetIfaceSelectCallback,
  handleSetInterfaceCallback,
  handleSetLangGroupCallback,
  handleSetLearningCallback,
  handleSetLearnLevelCallback,
  handleSetLearnToggleCallback,
  handleSetNativeCallback,
  handleSetNativeSelectCallback,
  handleSetRootCallback,
} from "../scenes/helpers/settings.helper.js";
import {
  buildCardTemplateKeyboard,
  buildTemplatesKeyboard,
  formatNotificationTimes,
  handleSettingsCommand,
} from "../scenes/settings.scene.js";

/** Default settings for tests */
const DEFAULT_SETTINGS = {
  interfaceLang: "en",
  nativeLang: "en",
  learningLangs: ["cs", "ru"],
  activeMode: "translate",
  timezone: "UTC",
  lastSourceLang: null,
};

/** The callback ids on a rendered inline keyboard, in render order. */
function callbackData(options: { reply_markup?: { inline_keyboard?: Array<Array<{ callback_data?: string }>> } }) {
  return (options.reply_markup?.inline_keyboard ?? [])
    .flat()
    .map((button) => button.callback_data)
    .filter((data): data is string => typeof data === "string");
}

/** Create a minimal mock BotContext */
function createMockCtx(callbackData?: string) {
  return {
    user: { id: 1, audienceGroup: "tester", subscriptionPlan: "free" },
    session: { activeMode: "translate" },
    from: { id: 12345 },
    chat: { id: 12345 },
    api: {},
    services: {
      userRepository: mockUserRepository,
      languageCache: mockLanguageCache,
      translationRequestRepository: mockTranslationRequestRepository,
      settings: {
        getPlanLimit: () =>
          Promise.resolve({
            name: "free",
            label: "Free",
            translationLimit: 20,
            aiCreditsPerDay: 20,
            creditCost: 1,
            isActive: true,
            isDefault: true,
          }),
      },
    },
    callbackQuery: callbackData ? { data: callbackData, message: { message_id: 100 } } : undefined,
    reply: vi.fn().mockResolvedValue({ message_id: 200 }),
    editMessageText: vi.fn().mockResolvedValue({}),
    editMessageReplyMarkup: vi.fn().mockResolvedValue({}),
    answerCallbackQuery: vi.fn().mockResolvedValue({}),
    deleteMessage: vi.fn().mockResolvedValue({}),
  } as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUserRepository.getSettings.mockResolvedValue(DEFAULT_SETTINGS as any);
  mockTranslationRequestRepository.getUserCreditsInWindow.mockResolvedValue(10);
});

describe("handleSettingsCommand", () => {
  it("shows settings with current language configuration", async () => {
    const ctx = createMockCtx();

    await handleSettingsCommand(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const text = ctx.reply.mock.calls[0][0] as string;
    expect(text).toContain("⚙️ Settings");
    expect(text).toContain("🇬🇧 English");
    expect(text).toContain("🇨🇿 Čeština");
    expect(text).toContain("🇷🇺 Русский");
    expect(text).toContain("10/20");
  });

  it("groups the root menu by subject instead of by field", async () => {
    const ctx = createMockCtx();

    await handleSettingsCommand(ctx);

    expect(callbackData(ctx.reply.mock.calls[0][1])).toEqual([
      "set:lang",
      "set:notif",
      "set:tpls",
      "set:plan",
      "set:changes",
      "set:close",
    ]);
  });

  it("gathers the translation and card templates in one sub-menu — a word notification is a card, so it has none of its own", () => {
    const data = (kb: InlineKeyboard): Array<string | undefined> =>
      kb.inline_keyboard.flat().map((button) => ("callback_data" in button ? button.callback_data : undefined));

    expect(data(buildTemplatesKeyboard("en"))).toEqual(["set:tpl", "set:card", "set:root"]);
    expect(data(buildCardTemplateKeyboard("en", DEFAULT_CARD_FRONT_FIELDS)).at(-1)).toBe("set:tpls");
  });

  it("returns the card template opened from the notification settings to them, through every toggle", () => {
    const data = (kb: InlineKeyboard): Array<string | undefined> =>
      kb.inline_keyboard.flat().map((button) => ("callback_data" in button ? button.callback_data : undefined));

    expect(data(buildCardTemplateKeyboard("en", DEFAULT_CARD_FRONT_FIELDS, "notifications"))).toEqual([
      "set:card:t:hint:n",
      "set:card:t:synonyms:n",
      "set:card:t:example:n",
      "set:notif",
    ]);
  });

  it("hides the changelog from anyone who is not an admin or tester", async () => {
    const ctx = createMockCtx();
    ctx.user.audienceGroup = "product";

    await handleSettingsCommand(ctx);

    expect(callbackData(ctx.reply.mock.calls[0][1])).not.toContain("set:changes");
  });

  it("handles missing settings gracefully", async () => {
    mockUserRepository.getSettings.mockResolvedValue(null);
    const ctx = createMockCtx();

    await handleSettingsCommand(ctx);

    expect(ctx.reply).toHaveBeenCalledTimes(1);
    const text = ctx.reply.mock.calls[0][0] as string;
    expect(text).toContain("⚙️ Settings");
  });
});

describe("handleSetNativeCallback", () => {
  it("shows language picker with all supported languages", async () => {
    const ctx = createMockCtx("set:native");

    await handleSetNativeCallback(ctx);

    expect(ctx.editMessageText).toHaveBeenCalledTimes(1);
    const text = ctx.editMessageText.mock.calls[0][0] as string;
    expect(text).toContain("native language");

    const opts = ctx.editMessageText.mock.calls[0][1];
    const buttons = opts.reply_markup.inline_keyboard.flat();
    const cbData = buttons.map((b: any) => b.callback_data);
    expect(cbData).toContain("set:native:en");
    expect(cbData).toContain("set:native:ru");
    expect(cbData).toContain("set:back");
  });
});

describe("handleSetNativeSelectCallback", () => {
  it("updates native language and returns to the language sub-menu", async () => {
    const ctx = createMockCtx("set:native:de");

    await handleSetNativeSelectCallback(ctx);

    expect(mockUserRepository.updateNativeLang).toHaveBeenCalledWith(1, "de");
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("🇩🇪 Deutsch"),
      }),
    );
    expect(ctx.editMessageText.mock.calls[0][0]).toContain("Languages");
  });

  it("ignores a forged code for a language the picker never offers", async () => {
    const ctx = createMockCtx("set:native:zz");

    await handleSetNativeSelectCallback(ctx);

    expect(mockUserRepository.updateNativeLang).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith();
  });
});

describe("handleSetLearningCallback", () => {
  it("shows multi-select with currently selected languages checked", async () => {
    const ctx = createMockCtx("set:learning");

    await handleSetLearningCallback(ctx);

    expect(ctx.editMessageText).toHaveBeenCalledTimes(1);
    const opts = ctx.editMessageText.mock.calls[0][1];
    const buttons = opts.reply_markup.inline_keyboard.flat();
    const labels = buttons.map((b: any) => b.text);

    // cs and ru should have ✅ prefix, en (native) should be excluded
    expect(labels).toContainEqual(expect.stringContaining("✅"));
  });

  it("excludes native language from the picker", async () => {
    const ctx = createMockCtx("set:learning");

    await handleSetLearningCallback(ctx);

    const opts = ctx.editMessageText.mock.calls[0][1];
    const buttons = opts.reply_markup.inline_keyboard.flat();
    const cbData = buttons.map((b: any) => b.callback_data);
    // Native lang (en) should not appear as a learning option
    expect(cbData).not.toContain("set:learn:en");
  });
});

describe("handleSetLearnToggleCallback", () => {
  it("asks for the level before saving a new learning language", async () => {
    const ctx = createMockCtx("set:learn:de");

    await handleSetLearnToggleCallback(ctx);

    // Language is NOT saved yet — only saved once the level is confirmed.
    expect(mockUserRepository.updateLearningLangs).not.toHaveBeenCalled();
    expect(mockUserRepository.setLanguageLevel).not.toHaveBeenCalled();
    // The CEFR level picker is shown for that language.
    expect(ctx.editMessageText).toHaveBeenCalled();
    const markup = ctx.editMessageText.mock.calls[0][1].reply_markup;
    const cbData = markup.inline_keyboard.flat().map((b: { callback_data: string }) => b.callback_data);
    expect(cbData).toContain("set:learn:lvl:de:A1");
    expect(cbData).toContain("set:learn:lvl:de:C2");
  });

  it("removes an existing learning language", async () => {
    const ctx = createMockCtx("set:learn:cs");

    await handleSetLearnToggleCallback(ctx);

    expect(mockUserRepository.updateLearningLangs).toHaveBeenCalledWith(1, ["ru"]);
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("Removed"),
      }),
    );
  });

  it("shows alert when max languages reached", async () => {
    mockUserRepository.getSettings.mockResolvedValue({
      ...DEFAULT_SETTINGS,
      learningLangs: ["cs", "ru", "de", "fr"],
    } as any);
    const ctx = createMockCtx("set:learn:it");

    await handleSetLearnToggleCallback(ctx);

    expect(mockUserRepository.updateLearningLangs).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith(expect.objectContaining({ show_alert: true }));
  });
});

describe("handleSetLearnLevelCallback", () => {
  it("saves the new language and its level on confirmation", async () => {
    const ctx = createMockCtx("set:learn:lvl:de:B2");

    await handleSetLearnLevelCallback(ctx);

    expect(mockUserRepository.updateLearningLangs).toHaveBeenCalledWith(1, ["cs", "ru", "de"]);
    expect(mockUserRepository.setLanguageLevel).toHaveBeenCalledWith(1, "de", "B2");
    // Returns to the learning-language list.
    expect(ctx.editMessageText).toHaveBeenCalled();
  });

  it("updates the level without duplicating an already-selected language", async () => {
    const ctx = createMockCtx("set:learn:lvl:cs:C1");

    await handleSetLearnLevelCallback(ctx);

    expect(mockUserRepository.updateLearningLangs).not.toHaveBeenCalled();
    expect(mockUserRepository.setLanguageLevel).toHaveBeenCalledWith(1, "cs", "C1");
  });

  it("rejects adding a level when max languages reached", async () => {
    mockUserRepository.getSettings.mockResolvedValue({
      ...DEFAULT_SETTINGS,
      learningLangs: ["cs", "ru", "de", "fr"],
    } as any);
    const ctx = createMockCtx("set:learn:lvl:it:A2");

    await handleSetLearnLevelCallback(ctx);

    expect(mockUserRepository.updateLearningLangs).not.toHaveBeenCalled();
    expect(mockUserRepository.setLanguageLevel).not.toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith(expect.objectContaining({ show_alert: true }));
  });
});

describe("handleSetInterfaceCallback", () => {
  it("shows interface language picker", async () => {
    const ctx = createMockCtx("set:interface");

    await handleSetInterfaceCallback(ctx);

    expect(ctx.editMessageText).toHaveBeenCalledTimes(1);
    const text = ctx.editMessageText.mock.calls[0][0] as string;
    expect(text).toContain("interface language");

    const opts = ctx.editMessageText.mock.calls[0][1];
    const buttons = opts.reply_markup.inline_keyboard.flat();
    const cbData = buttons.map((b: any) => b.callback_data);
    expect(cbData).toContain("set:iface:en");
    expect(cbData).toContain("set:iface:ru");
    expect(cbData).toContain("set:back");
  });
});

describe("handleSetIfaceSelectCallback", () => {
  it("updates interface language and calls setUserCommands", async () => {
    const ctx = createMockCtx("set:iface:ru");

    await handleSetIfaceSelectCallback(ctx);

    expect(mockUserRepository.updateInterfaceLang).toHaveBeenCalledWith(1, "ru");
    expect(setUserCommands).toHaveBeenCalledWith(ctx.api, 12345, "ru");
    expect(ctx.answerCallbackQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining("🇷🇺 Русский"),
      }),
    );
    // Re-renders settings menu
    expect(ctx.editMessageText).toHaveBeenCalled();
  });
});

describe("language sub-menu", () => {
  it("offers the three language questions and a way back to the root", async () => {
    const ctx = createMockCtx("set:lang");

    await handleSetLangGroupCallback(ctx);

    expect(callbackData(ctx.editMessageText.mock.calls[0][1])).toEqual([
      "set:native",
      "set:learning",
      "set:interface",
      "set:root",
    ]);
  });

  it("returns a picker to the language sub-menu rather than the settings root", async () => {
    const ctx = createMockCtx("set:back");

    await handleSetBackCallback(ctx);

    const text = ctx.editMessageText.mock.calls[0][0] as string;
    expect(text).toContain("Languages");
    expect(text).not.toContain("⚙️ Settings");
    expect(ctx.answerCallbackQuery).toHaveBeenCalled();
  });

  it("returns the sub-menu to the settings root", async () => {
    const ctx = createMockCtx("set:root");

    await handleSetRootCallback(ctx);

    const text = ctx.editMessageText.mock.calls[0][0] as string;
    expect(text).toContain("⚙️ Settings");
    expect(ctx.answerCallbackQuery).toHaveBeenCalled();
  });
});

describe("handleSetCloseCallback", () => {
  it("deletes the settings message", async () => {
    const ctx = createMockCtx("set:close");

    await handleSetCloseCallback(ctx);

    expect(ctx.deleteMessage).toHaveBeenCalled();
    expect(ctx.answerCallbackQuery).toHaveBeenCalled();
  });

  it("falls back to removing keyboard when delete fails", async () => {
    const ctx = createMockCtx("set:close");
    ctx.deleteMessage.mockRejectedValue(new Error("too old"));

    await handleSetCloseCallback(ctx);

    expect(ctx.editMessageReplyMarkup).toHaveBeenCalledWith({
      reply_markup: { inline_keyboard: [] },
    });
    expect(ctx.answerCallbackQuery).toHaveBeenCalled();
  });
});

describe("formatNotificationTimes", () => {
  it("renders the product default for a user who has never picked a time", async () => {
    // Notifications ship switched on and an empty schedule resolves to the
    // product default at send time. A dash here would tell the user nothing is
    // scheduled while the cards keep arriving — both sides must resolve alike.
    const { DEFAULT_NOTIFICATION_TIME } = await import("@polyglot/core");

    expect(formatNotificationTimes([])).toBe(DEFAULT_NOTIFICATION_TIME);
  });

  it("lists the user's own slots in chronological order once they pick", () => {
    expect(formatNotificationTimes(["20:00", "08:30"])).toBe("08:30, 20:00");
  });
});
