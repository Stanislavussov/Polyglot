/**
 * Settings scene — /settings command handler.
 * Main menu shows language config + notification status line.
 * Notification details are in a sub-menu (set:notif).
 * Callback handlers are in helpers/settings.helper.ts.
 */
import {
  CARD_FRONT_FIELD_KEYS,
  type CardFrontFields,
  DEFAULT_NOTIFICATION_BATCH_SIZE,
  DEFAULT_NOTIFICATION_TIME,
  evaluatePlanRateLimit,
  formatNotificationTime,
  getLangDisplay,
  getMonthlyWindowReset,
  getMonthlyWindowStart,
  type I18nKey,
  isSupported,
  type NotificationChannel,
  type PlanLimitConfig,
  parseNotificationMinutes,
  resolvePlanLimit,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { canUseChangesCommand } from "../commands/changes.js";
import type { BotContext } from "../types.js";
import { editMessageTextOrReply } from "./helpers/edit-message.helper.js";

/** Format a list of "HH:MM" times as a sorted, normalized, comma-separated string ("—" when empty). */
export function formatNotificationTimes(times: string[]): string {
  // An empty list means "never picked a time", and since notifications ship
  // switched on the scheduler sends at the product default anyway. Rendering a
  // dash here would tell the user nothing is scheduled while cards keep
  // arriving — the same resolution has to happen on both sides.
  if (times.length === 0) return DEFAULT_NOTIFICATION_TIME;
  return [...times]
    .map(parseNotificationMinutes)
    .sort((a, b) => a - b)
    .map(formatNotificationTime)
    .join(", ");
}

/**
 * Localized label for a notification type.
 *
 * The stored value is the enum (`srs`), which used to reach the screen verbatim —
 * both here and in the sub-menu — so the type line read "Type — srs" in every language.
 */
export function notifTypeLabel(type: string, lang: SupportedLang): string {
  switch (type) {
    case "srs":
      return t("notifTypeSrs", lang);
    case "suggested":
      return t("notifTypeSuggested", lang);
    case "contextual":
      return t("notifTypeContextual", lang);
    case "expressions":
      return t("notifTypeExpressions", lang);
    default:
      return type;
  }
}

/**
 * Build the settings main menu text.
 *
 * Every line is `Label — value`, with no per-line icon: the screen is a list of five
 * answers to the same question, and an icon on each one made them read as five unrelated
 * features. Icons live on the buttons below instead, where they mark a tap target. Flags
 * stay — they identify a language, they do not decorate it.
 */
export function buildSettingsText(
  nativeLang: string,
  learningLangs: string[],
  interfaceLang: string,
  lang: SupportedLang,
  notifEnabled?: boolean,
  notifTimes?: string[],
  notifType?: string,
  planUsage?: string,
): string {
  const notifStatus = notifEnabled
    ? `${t("settingsNotifEnabled", lang)} · ${formatNotificationTimes(notifTimes ?? [])} · ${notifTypeLabel(notifType ?? "srs", lang)}`
    : t("settingsNotifDisabled", lang);

  return [
    t("settingsTitle", lang),
    "",
    t("settingsNativeLang", lang, { lang: getLangDisplay(nativeLang) }),
    t("settingsLearningLangs", lang, {
      langs: learningLangs.map(getLangDisplay).join(", ") || "—",
    }),
    t("settingsInterfaceLang", lang, { lang: getLangDisplay(interfaceLang) }),
    planUsage ?? "",
    "",
    notifStatus,
  ].join("\n");
}

/**
 * Build the settings root keyboard.
 *
 * One row per subject rather than one row per field: the three language pickers used
 * to sit here side by side with notifications, so changing a notification time meant
 * reading past two questions about languages first. `showChanges` follows
 * `canUseChangesCommand` — the changelog is an internal tool and the button is absent,
 * not disabled, for everyone else.
 */
export function buildSettingsKeyboard(lang: SupportedLang, options: { showChanges?: boolean } = {}): InlineKeyboard {
  const kb = new InlineKeyboard();
  kb.text(t("settingsGroupLanguages", lang), "set:lang").row();
  kb.text(t("settingsNotifManage", lang), "set:notif").row();
  kb.text(t("settingsGroupTemplate", lang), "set:tpls").row();
  kb.text(t("settingsGroupPlan", lang), "set:plan").row();
  if (options.showChanges) {
    kb.text(t("settingsGroupChanges", lang), "set:changes").row();
  }
  kb.text(t("settingsClose", lang), "set:close").row();
  return kb;
}

/**
 * Build the language sub-menu keyboard.
 *
 * `set:back` from a picker lands here rather than at the settings root, so the three
 * questions stay one level apart from everything else.
 */
export function buildLangGroupKeyboard(lang: SupportedLang): InlineKeyboard {
  const kb = new InlineKeyboard();
  kb.text(t("settingsChangeNative", lang), "set:native").row();
  kb.text(t("settingsChangeLearning", lang), "set:learning").row();
  kb.text(t("settingsChangeInterface", lang), "set:interface").row();
  kb.text(`⬅️ ${t("back", lang)}`, "set:root").row();
  return kb;
}

/**
 * Build the templates sub-menu keyboard. Translation and card each shape what one surface
 * shows — a word notification is a card, so the card template shapes it too — and they
 * share one root row. Their screens' Back returns here.
 */
export function buildTemplatesKeyboard(lang: SupportedLang): InlineKeyboard {
  const kb = new InlineKeyboard();
  kb.text(t("templatesTranslation", lang), "set:tpl").row();
  kb.text(t("templatesCard", lang), "set:card").row();
  kb.text(`⬅️ ${t("back", lang)}`, "set:root").row();
  return kb;
}

const CARD_FIELD_LABELS: Record<keyof CardFrontFields, I18nKey> = {
  hint: "cardFieldHint",
  synonyms: "cardFieldSynonyms",
  example: "cardFieldExample",
};

/** `preview` is the front of the user's latest saved word, already rendered; absent for an empty dictionary. */
export function buildCardTemplateText(lang: SupportedLang, preview?: string): string {
  const body = preview ? `${t("cardTemplatePreview", lang)}\n\n${preview}` : t("cardTemplateNoPreview", lang);
  return `${t("cardTemplateTitle", lang)}\n\n${body}`;
}

/** Which menu opened the card template — its Back returns there. */
export type CardTemplateOrigin = "templates" | "notifications";

/**
 * The notification settings open the same card template (a word notification is a card),
 * so the origin rides every callback on the screen as a `:n` suffix: a toggle re-renders
 * the screen, and its Back must still lead back to where the reader came from.
 */
export const CARD_TEMPLATE_FROM_NOTIFICATIONS = ":n";

export function buildCardTemplateKeyboard(
  lang: SupportedLang,
  fields: CardFrontFields,
  origin: CardTemplateOrigin = "templates",
): InlineKeyboard {
  const suffix = origin === "notifications" ? CARD_TEMPLATE_FROM_NOTIFICATIONS : "";
  const kb = new InlineKeyboard();
  for (const key of CARD_FRONT_FIELD_KEYS) {
    kb.text(`${fields[key] ? "✅" : "▫️"} ${t(CARD_FIELD_LABELS[key], lang)}`, `set:card:t:${key}${suffix}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, origin === "notifications" ? "set:notif" : "set:tpls").row();
  return kb;
}

/**
 * Build the notification sub-menu text with all details.
 */
export function buildNotifSubText(
  lang: SupportedLang,
  notifEnabled: boolean,
  notifTimes: string[],
  notifType: string,
  timezone: string,
  notifContext: string | null,
  batchSize: number = DEFAULT_NOTIFICATION_BATCH_SIZE,
  channel: NotificationChannel = "bot",
  newsEnabled = true,
): string {
  const statusLine = notifEnabled ? t("settingsNotifStatusOn", lang) : t("settingsNotifStatusOff", lang);

  const lines = [
    t("settingsNotifSubTitle", lang),
    "",
    statusLine,
    t("settingsNotifTimes", lang, { times: formatNotificationTimes(notifTimes) }),
    t("settingsNotifType", lang, { type: notifTypeLabel(notifType, lang) }),
    ...(sendsAiContent(notifType) ? [] : [t("settingsNotifBatch", lang, { count: batchSize })]),
    t("settingsNotifTimezone", lang, { timezone }),
    t("settingsNotifChannel", lang, {
      channel: t(channel === "web" ? "settingsNotifChannelWeb" : "settingsNotifChannelBot", lang),
    }),
  ];

  if (notifType === "contextual") {
    lines.push(
      t("settingsNotifContext", lang, {
        context: notifContext || t("settingsNotifContextNotSet", lang),
      }),
    );
  }

  lines.push(t(newsEnabled ? "settingsNewsOn" : "settingsNewsOff", lang));
  return lines.join("\n");
}

/** Contextual and expressions subscribers get AI content, never a deck, so the deck size does nothing for them. */
function sendsAiContent(notifType: string): boolean {
  return notifType === "contextual" || notifType === "expressions";
}

/**
 * Build the notification sub-menu keyboard.
 */
export function buildNotifSubKeyboard(
  lang: SupportedLang,
  notifEnabled: boolean,
  notifType: string,
  channel: NotificationChannel = "bot",
): InlineKeyboard {
  const kb = new InlineKeyboard();
  // The web app's choice can only be made in the web app (it needs that device's
  // permission); the bot offers the way back.
  if (channel === "web") kb.text(t("settingsNotifUseTelegram", lang), "set:notif:channel:bot").row();
  kb.text(notifEnabled ? t("settingsNotifDisable", lang) : t("settingsNotifEnable", lang), "set:notif:toggle").row();
  if (notifEnabled) {
    kb.text(t("settingsNotifChooseTimes", lang), "set:notif:time").row();
    kb.text(t("settingsNotifChooseType", lang), "set:notif:type").row();
    if (!sendsAiContent(notifType)) kb.text(t("settingsNotifChooseBatch", lang), "set:notif:batch").row();
    kb.text(t("settingsNotifChooseTimezone", lang), "set:notif:tz").row();
    if (notifType === "contextual") {
      kb.text(t("settingsNotifChooseContext", lang), "set:notif:context").row();
    }
    kb.text(t("settingsNotifChooseTemplate", lang), `set:card${CARD_TEMPLATE_FROM_NOTIFICATIONS}`).row();
  }
  // Outside the reminders' switch: news can be refused, or wanted, whatever is chosen there.
  kb.text(t("settingsNewsToggle", lang), "set:notif:news").row();
  kb.text(`⬅️ ${t("back", lang)}`, "set:notif:back").row();
  return kb;
}

/**
 * The settings root as text + keyboard.
 *
 * Shared by the command and the in-place re-render so the two cannot drift: they used to
 * be separate bodies, and one of them counted credits over a DAILY window while both
 * formatted the number against the MONTHLY limit — so re-rendering the screen silently
 * inflated the remaining balance.
 */
async function loadSettingsView(ctx: BotContext): Promise<{ text: string; keyboard: InlineKeyboard }> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang = (isSupported(iLang) ? iLang : "en") as SupportedLang;

  const plan = ctx.user.subscriptionPlan ?? "free";
  const usedCredits = await ctx.services.translationRequestRepository.getUserCreditsInWindow(
    ctx.user.id,
    getMonthlyWindowStart(),
  );
  const planLimit = await resolvePlanLimit(ctx.services.settings, plan);

  return {
    text: buildSettingsText(
      settings?.nativeLang ?? "en",
      settings?.learningLangs ?? [],
      settings?.interfaceLang ?? "en",
      lang,
      settings?.notificationEnabled ?? true,
      settings?.notificationTimes ?? [],
      settings?.notificationType ?? "srs",
      formatPlanUsageFromConfig(planLimit, usedCredits, lang),
    ),
    keyboard: buildSettingsKeyboard(lang, { showChanges: canUseChangesCommand(ctx.user.audienceGroup) }),
  };
}

/** /settings command handler — answers with a message of its own. */
export async function handleSettingsCommand(ctx: BotContext): Promise<void> {
  const { text, keyboard } = await loadSettingsView(ctx);
  await ctx.reply(text, { reply_markup: keyboard, parse_mode: "HTML" });
}

/** Re-renders the settings root over the message the tap came from. */
export async function renderSettingsInPlace(ctx: BotContext): Promise<void> {
  const { text, keyboard } = await loadSettingsView(ctx);
  await editMessageTextOrReply(ctx, text, { reply_markup: keyboard, parse_mode: "HTML" });
}

export function formatPlanUsageFromConfig(plan: PlanLimitConfig, usedCredits: number, lang: SupportedLang): string {
  const status = evaluatePlanRateLimit(
    { plan: plan.name, label: plan.label, creditsPerDay: plan.translationLimit },
    usedCredits,
    0,
    getMonthlyWindowReset(),
  );
  if (plan.translationLimit === null) {
    return t("settingsPlanUnlimited", lang, { plan: plan.label });
  }
  return t("settingsPlan", lang, {
    plan: plan.label,
    remaining: status.remainingCredits ?? 0,
    limit: plan.translationLimit,
  });
}
