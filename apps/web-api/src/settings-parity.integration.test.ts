/**
 * Spec — the bot's settings surfaces on the web, over the bot's own repositories:
 *
 * 1. Notification preferences (on/off, times, type, batch size, timezone, context) are
 *    written where the bot's scheduler reads them; out-of-range values are refused; turning
 *    notifications on with no schedule seeds the admin default, as the bot's toggle does.
 * 2. The card template: save, reset, preview; a translated card drops what it turns off.
 * 3. The plan screen lists the admin-owned catalog and links upgrades to the bot.
 * 4. Release notes stay in the bot's /changes: the web serves none, to a tester neither.
 * 5. A report lands in the same table as the bot's /report-issue and is mailed to support.
 */
import { reportedIssueRepository } from "@polyglot/adapter-db";
import { type AIPort, learnerDay, type MailMessage, withReportMail } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

async function arrange(options: { plan?: string } = {}) {
  const web = await createWebHarness({ ai: deterministicTranslateAi() });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, options);
  const { cookie } = await web.login(telegramId);
  return { web, cookie, userId };
}

const ALL_OFF = {
  synonyms: false,
  examples: false,
  alternatives: false,
  equivalentNote: false,
  connotationWarning: false,
};

describe("web notification settings", () => {
  it("writes the preferences the bot's scheduler reads", async () => {
    const { web, cookie, userId } = await arrange();

    const res = await web.call(cookie, "PATCH", "/api/settings/notifications", {
      enabled: true,
      times: ["21:30", "08:00", "08:00"],
      type: "contextual",
      batchSize: 5,
      timezone: "Europe/Prague",
      context: "I work in a hospital",
    });

    expect(res.status).toBe(200);
    const stored = await web.bot.services.userRepository.getSettings(userId);
    expect(stored).toMatchObject({
      notificationEnabled: true,
      notificationTimes: ["08:00", "21:30"],
      notificationType: "contextual",
      notificationBatchSize: 5,
      timezone: "Europe/Prague",
      notificationContext: "I work in a hospital",
    });
    expect((res.body as { notifications: { times: string[] } }).notifications.times).toEqual(["08:00", "21:30"]);
  });

  it("gives no daily limit back when the timezone changes: the day that was running counts to its end", async () => {
    const { web, cookie, userId } = await arrange();
    const settings = () => web.bot.services.userRepository.getSettings(userId);
    const before = learnerDay(await settings());
    for (const timezone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "Asia/Tokyo"]) {
      await web.call(cookie, "PATCH", "/api/settings/notifications", { timezone });
      expect(learnerDay(await settings()).start.getTime()).toBeLessThanOrEqual(before.start.getTime());
    }
  });

  it("refuses what the bot's screen never offers", async () => {
    const { web, cookie } = await arrange();
    const refused = [
      { times: [] },
      { times: ["08:15"] },
      { times: Array.from({ length: 13 }, (_, i) => `${String(i).padStart(2, "0")}:00`) },
      { type: "daily" },
      { batchSize: 4 },
      { timezone: "Mars/Olympus" },
    ];
    for (const body of refused) {
      expect((await web.call(cookie, "PATCH", "/api/settings/notifications", body)).status).toBe(400);
    }
  });

  it("turns the product news in Telegram off and on, apart from the reminders", async () => {
    const { web, cookie, userId } = await arrange();
    const patch = async (news: boolean) => {
      const { body } = await web.call(cookie, "PATCH", "/api/settings/notifications", { news });
      return (body as { notifications: { news: boolean | null; enabled: boolean } }).notifications;
    };
    const before = await web.bot.services.userRepository.getSettings(userId);

    expect((await patch(false)).news).toBe(false);
    expect(await web.bot.services.userRepository.getSettings(userId)).toMatchObject({
      newsEnabled: false,
      notificationEnabled: before?.notificationEnabled,
    });
    expect((await patch(true)).news).toBe(true);
  });

  it("seeds the admin default time when notifications are turned on with no schedule", async () => {
    const { web, cookie, userId } = await arrange();
    await web.bot.services.notificationRepository.updatePrefs(userId, {
      notificationEnabled: false,
      notificationTimes: [],
    });
    const { defaultTime } = await web.bot.services.settings.getNotificationDefaults();

    await web.call(cookie, "PATCH", "/api/settings/notifications", { enabled: true });

    const stored = await web.bot.services.userRepository.getSettings(userId);
    expect(stored?.notificationEnabled).toBe(true);
    expect(stored?.notificationTimes).toEqual([defaultTime]);
  });
});

/** Answers a language block with every optional section filled; the block's schema decides which of them survive. */
function richTranslateAi(): ReturnType<typeof deterministicTranslateAi> {
  const base = deterministicTranslateAi();
  const generateObject: AIPort["generateObject"] = async (prompt, schema, ...rest) => {
    const block = schema.safeParse({
      text: "a piece of cake",
      synonyms: [{ text: "a breeze" }],
      examples: [{ context: "neutral", target: "Byla to brnkačka.", native: "It was a piece of cake." }],
      expressionType: "idiomatic_equivalent",
      equivalentNote: "Closest English idiom.",
      usageNote: "Everyday speech.",
      alternatives: [{ text: "child's play", synonyms: [] }],
      connotationWarning: "Informal.",
    });
    if (block.success) return block.data;
    if (!base.generateObject) throw new Error("the translate mock lost generateObject");
    return base.generateObject(prompt, schema, ...rest);
  };
  return { ...base, generateObject };
}

describe("web card template", () => {
  it("saves a custom template the bot reads, previews it and resets it", async () => {
    const { web, cookie, userId } = await arrange();

    const saved = await web.call(cookie, "PUT", "/api/template", { fields: { ...ALL_OFF, synonyms: true } });
    expect(saved.body).toMatchObject({ custom: true, fields: { synonyms: true, examples: false } });
    expect((await web.bot.services.translationTemplateRepository.getByUserId(userId))?.fields).toMatchObject({
      synonyms: true,
      examples: false,
    });

    const preview = await web.call(cookie, "POST", "/api/template/preview", { fields: { ...ALL_OFF, synonyms: true } });
    const [sample] = (preview.body as { translations: { synonyms: string[]; examples: unknown[] }[] }).translations;
    expect(sample?.synonyms.length).toBeGreaterThan(0);
    expect(sample?.examples).toEqual([]);

    const reset = await web.call(cookie, "DELETE", "/api/template");
    expect(reset.body).toMatchObject({ custom: false });
    expect(await web.bot.services.translationTemplateRepository.getByUserId(userId)).toBeNull();
  });

  it("changes the preview with every single switch, in the interface language", async () => {
    const { web, cookie, userId } = await arrange();
    await web.bot.services.userRepository.updateInterfaceLang(userId, "ru");
    const preview = async (fields: object) =>
      (await web.call(cookie, "POST", "/api/template/preview", { fields })).body as { original: string };

    const bare = await preview(ALL_OFF);
    expect(bare.original).toBe("проще простого");
    for (const key of Object.keys(ALL_OFF)) {
      expect(await preview({ ...ALL_OFF, [key]: true }), key).not.toEqual(bare);
    }
  });

  it("refuses a template with an unknown field", async () => {
    const { web, cookie } = await arrange();
    const res = await web.call(cookie, "PUT", "/api/template", { fields: { ...ALL_OFF, emoji: true } });
    expect(res.status).toBe(400);
  });

  it("shows a translated card without the sections the template turns off", async () => {
    const { web, cookie } = await arrange();
    await web.call(cookie, "PUT", "/api/template", { fields: ALL_OFF });

    const card = await web.call(cookie, "POST", "/api/translate", { text: "hello", sourceLang: "en" });

    expect(card.status).toBe(200);
    for (const translation of (card.body as { translations: { examples: unknown[]; synonyms: unknown[] }[] })
      .translations) {
      expect(translation.examples).toEqual([]);
      expect(translation.synonyms).toEqual([]);
    }
  });
});

describe("web card switches on a word from the learning language", () => {
  it("shows each section only when its switch is on", async () => {
    const web = await createWebHarness({ ai: richTranslateAi() });
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
    const { cookie } = await web.login(telegramId);
    const translate = async (fields: object) => {
      await web.call(cookie, "PUT", "/api/template", { fields });
      const res = await web.call(cookie, "POST", "/api/translate", { text: "brnkačka", sourceLang: "cs" });
      expect(res.status).toBe(200);
      const card = res.body as { translations: Record<string, unknown>[]; sourceUsage: { examples: unknown[] } };
      const native = card.translations.find((translation) => translation.lang === "en");
      return {
        synonyms: (native?.synonyms as unknown[]).length > 0,
        examples: card.sourceUsage.examples.length > 0,
        alternatives: (native?.alternatives as unknown[]).length > 0,
        equivalentNote: native?.equivalentNote !== null,
        connotationWarning: native?.connotationWarning !== null,
      };
    };

    for (const key of Object.keys(ALL_OFF)) {
      const fields = { ...ALL_OFF, [key]: true };
      expect(await translate(fields), key).toEqual(fields);
    }
  });
});

describe("web plan screen", () => {
  it("shows every tier — Free first, then the catalog cheapest first — marks the current one, and links the bot", async () => {
    const { web, cookie } = await arrange();

    const res = await web.call(cookie, "GET", "/api/plan");

    expect(res.status).toBe(200);
    const body = res.body as {
      current: { name: string; trial: boolean };
      plans: { name: string; priceUsdCents: number; current: boolean }[];
      upgradeUrl: string;
    };
    expect(body.current).toMatchObject({ name: "free", trial: false });
    const catalog = (await web.bot.services.settings.getPlanLimits()).filter((p) => p.isActive && p.priceUsdCents);
    const [free, ...forSale] = body.plans;
    expect(free).toMatchObject({ name: "free", priceUsdCents: 0, current: true });
    expect(forSale.map((p) => p.name).sort()).toEqual(catalog.map((p) => p.name).sort());
    expect(forSale.every((p) => !p.current)).toBe(true);
    const prices = forSale.map((p) => p.priceUsdCents);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(body.upgradeUrl).toBe("https://t.me/harness_bot?start=plan");
  });

  it("names the features a paid plan unlocks", async () => {
    const { web, cookie } = await arrange({ plan: "pro" });

    const body = (await web.call(cookie, "GET", "/api/plan")).body as { current: { name: string; features: string[] } };

    expect(body.current.name).toBe("pro");
    expect(body.current.features).toContain("pronunciation");
  });
});

describe("web release notes", () => {
  it("are not served on the web, even to a tester", async () => {
    const { web, cookie, userId } = await arrange();
    await web.bot.services.userRepository.updateAudienceGroup(userId, "tester");

    expect((await web.call(cookie, "GET", "/api/changes")).status).toBe(404);
  });
});

describe("web issue report", () => {
  it("lands where the bot's reports land", async () => {
    const { web, cookie, userId } = await arrange();

    const res = await web.call(cookie, "POST", "/api/report", {
      type: "bug",
      description: "The play button is silent",
    });

    expect(res.status).toBe(204);
    const [issue] = await reportedIssueRepository.findByUser(userId);
    expect(issue).toMatchObject({ type: "bug", description: "The play button is silent" });
  });

  it("is mailed to support, and a failing mail does not fail the report", async () => {
    const { web, cookie, userId } = await arrange();
    const send = vi.fn((_message: MailMessage) => Promise.reject(new Error("provider down")));
    web.bot.services.reportedIssueRepository = withReportMail(reportedIssueRepository, { send });

    const res = await web.call(cookie, "POST", "/api/report", { type: "bug", description: "The page is blank" });

    expect(res.status).toBe(204);
    const [issue] = await reportedIssueRepository.findByUser(userId);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].subject).toBe(`[Bug #${issue!.id}] The page is blank`);
  });

  it("refuses an empty or over-long report", async () => {
    const { web, cookie } = await arrange();
    for (const description of ["   ", "x".repeat(4001)]) {
      expect((await web.call(cookie, "POST", "/api/report", { type: "bug", description })).status).toBe(400);
    }
  });

  it("keeps a detailed report with the area the reporter picked and their screenshot", async () => {
    const { web, cookie, userId } = await arrange();
    const steps = `Open a saved word, tap play.\n${"Nothing is heard. ".repeat(100)}`;

    const res = await web.call(cookie, "POST", "/api/report", {
      type: "bug",
      area: "dictionary",
      description: steps,
      screenshot: Buffer.from(PNG).toString("base64"),
    });

    expect(res.status).toBe(204);
    const [issue] = await reportedIssueRepository.findByUser(userId);
    expect(issue).toMatchObject({ type: "bug", area: "dictionary", description: steps.trim() });
    const stored = await reportedIssueRepository.getScreenshot(issue!.id);
    expect(stored?.mime).toBe("image/png");
    expect(Buffer.from(stored!.data).equals(Buffer.from(PNG))).toBe(true);
  });

  it("refuses an unknown area and a screenshot that is not a picture, storing nothing", async () => {
    const { web, cookie, userId } = await arrange();

    const unknownArea = await web.call(cookie, "POST", "/api/report", {
      type: "bug",
      area: "kitchen",
      description: "Broken",
    });
    const notAPicture = await web.call(cookie, "POST", "/api/report", {
      type: "bug",
      area: "translation",
      description: "Broken",
      screenshot: Buffer.from("<svg onload=alert(1)>").toString("base64"),
    });

    expect(unknownArea.status).toBe(400);
    expect(notAPicture).toMatchObject({ status: 400, body: { code: "invalid_screenshot" } });
    expect(await reportedIssueRepository.findByUser(userId)).toEqual([]);
  });
});

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
