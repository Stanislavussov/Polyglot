/**
 * Settings callback handlers — set:* callbacks.
 * Manages native/learning/interface language pickers, notification prefs, and close.
 */
import {
  type CardFrontFields,
  CEFR_LEVELS,
  DEFAULT_NOTIFICATION_BATCH_SIZE,
  formatNotificationTime,
  isCardFrontField,
  isNotificationBatchSize,
  isSupported,
  logEvent,
  moveToTimezone,
  NOTIFICATION_BATCH_SIZES,
  NOTIFICATION_TYPES,
  type NotificationType,
  parseNotificationMinutes,
  type SupportedLang,
  t,
  validateLanguageSettings,
} from "@polyglot/core";
import { InlineKeyboard } from "grammy";
import { changesCommand } from "../../commands/changes.js";
import { setUserCommands } from "../../commands/commands.js";
import { MAX_LEARNING_LANGS, MAX_NOTIFICATION_TIMES } from "../../constants.js";
import { trackProductEvent } from "../../observability/product-events.js";
import { renderCardFront } from "../../renderers/word-card.js";
import type { BotContext } from "../../types.js";
import { makeLangCodeResolver } from "../../utils/language-order.js";
import {
  buildCardTemplateKeyboard,
  buildCardTemplateText,
  buildLangGroupKeyboard,
  buildNotifSubKeyboard,
  buildNotifSubText,
  buildTemplatesKeyboard,
  CARD_TEMPLATE_FROM_NOTIFICATIONS,
  type CardTemplateOrigin,
  notifTypeLabel,
  renderSettingsInPlace,
} from "../settings.scene.js";
import { handleTemplateCommand } from "../template.scene.js";
import { dismissMenuMessage, editMessageReplyMarkupOrIgnore, editMessageTextOrReply } from "./edit-message.helper.js";
import { sendUpgradeScreen } from "./subscription.helper.js";

/** Resolve interface language from user settings */
async function getLang(ctx: BotContext): Promise<SupportedLang> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  return (isSupported(iLang) ? iLang : "en") as SupportedLang;
}

/** A picker callback is forgeable, so a code is checked by the same rules the web settings form uses. */
async function isValidLanguageWrite(
  ctx: BotContext,
  patch: { interfaceLang?: string; nativeLang?: string; learningLangs?: string[] },
): Promise<boolean> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const known = (code: string) => ctx.services.languageCache.getSupportedLangs().some((l) => l.code === code);
  return validateLanguageSettings(patch, {
    currentNativeLang: settings?.nativeLang,
    isKnownLang: known,
    isInterfaceLang: isSupported,
  }).ok;
}

async function showLangGroupMenu(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  await editMessageTextOrReply(ctx, t("settingsLangGroupTitle", lang), {
    reply_markup: buildLangGroupKeyboard(lang),
    parse_mode: "HTML",
  });
}

/** Re-render the notification sub-menu */
async function buildNotifSubScreen(ctx: BotContext): Promise<{ text: string; keyboard: InlineKeyboard }> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang = (isSupported(iLang) ? iLang : "en") as SupportedLang;
  const notifEnabled = settings?.notificationEnabled ?? true;
  const notifTimes = settings?.notificationTimes ?? [];
  const notifType = settings?.notificationType ?? "srs";
  const timezone = settings?.timezone ?? "UTC";
  const notifContext = settings?.notificationContext ?? null;
  const batchSize = settings?.notificationBatchSize ?? DEFAULT_NOTIFICATION_BATCH_SIZE;
  const channel = settings?.notificationChannel ?? "bot";

  return {
    text: buildNotifSubText(
      lang,
      notifEnabled,
      notifTimes,
      notifType,
      timezone,
      notifContext,
      batchSize,
      channel,
      settings?.newsEnabled,
    ),
    keyboard: buildNotifSubKeyboard(lang, notifEnabled, notifType, channel),
  };
}

async function showNotifSubMenu(ctx: BotContext): Promise<void> {
  const { text, keyboard } = await buildNotifSubScreen(ctx);
  await editMessageTextOrReply(ctx, text, { reply_markup: keyboard, parse_mode: "HTML" });
}

/**
 * notif:settings — the button every notification carries. The screen arrives as a
 * message of its own: editing it into the notification would throw away the word
 * the reader was just shown.
 */
export async function handleNotifSettingsCallback(ctx: BotContext): Promise<void> {
  await ctx.answerCallbackQuery();
  const { text, keyboard } = await buildNotifSubScreen(ctx);
  await ctx.reply(text, { reply_markup: keyboard, parse_mode: "HTML" });
}

/** set:native — show native language picker */
export async function handleSetNativeCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const kb = new InlineKeyboard();
  for (const l of ctx.services.languageCache.getSupportedLangs()) {
    kb.text(ctx.services.languageCache.getLangDisplay(l.code), `set:native:${l.code}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:back").row();

  await editMessageTextOrReply(ctx, t("settingsChooseNative", lang), {
    reply_markup: kb,
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** set:native:{code} — select a native language */
export async function handleSetNativeSelectCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const code = data.replace("set:native:", "");
  const lang = await getLang(ctx);
  if (!(await isValidLanguageWrite(ctx, { nativeLang: code }))) {
    await ctx.answerCallbackQuery();
    return;
  }

  const previousNative = (await ctx.services.userRepository.getSettings(ctx.user.id))?.nativeLang ?? null;
  await ctx.services.userRepository.updateNativeLang(ctx.user.id, code);
  // Before/after, because a mis-set native language silently changes every
  // later translation direction and is invisible from the result alone.
  logEvent("settings.native_lang_changed", { from: previousNative, to: code });
  await ctx.answerCallbackQuery({
    text: t("settingsNativeUpdated", lang, { lang: ctx.services.languageCache.getLangDisplay(code) }),
  });
  await showLangGroupMenu(ctx);
}

/** set:learning — show learning language multi-select */
export async function handleSetLearningCallback(ctx: BotContext): Promise<void> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang = (isSupported(iLang) ? iLang : "en") as SupportedLang;
  const nativeLang = settings?.nativeLang ?? "en";
  const selected = settings?.learningLangs ?? [];

  // The picker hides the native language; log the exact offered set so a future
  // "language X is missing" report can be traced to the excluded native.
  const offered = ctx.services.languageCache
    .getSupportedLangs()
    .map((l) => l.code)
    .filter((code) => code !== nativeLang);
  logEvent("settings.learning_picker_opened", { nativeLang, selected, offered }, "debug");

  const kb = buildLearningKeyboard(ctx, selected, nativeLang, lang);
  await editMessageTextOrReply(ctx, t("settingsChooseLearning", lang), {
    reply_markup: kb,
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** Build multi-select keyboard for learning languages */
function buildLearningKeyboard(
  ctx: BotContext,
  selected: string[],
  nativeLang: string,
  lang: SupportedLang,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const l of ctx.services.languageCache.getSupportedLangs()) {
    if (l.code === nativeLang) continue;
    const isSelected = selected.includes(l.code);
    const prefix = isSelected ? "✅ " : "";
    kb.text(`${prefix}${ctx.services.languageCache.getLangDisplay(l.code)}`, `set:learn:${l.code}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:back").row();
  return kb;
}

/** Build the CEFR level picker shown after a new learning language is chosen. */
function buildLevelKeyboard(code: string, lang: SupportedLang): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const level of CEFR_LEVELS) {
    kb.text(level, `set:learn:lvl:${code}:${level}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:learning").row();
  return kb;
}

/**
 * set:learn:{code} — tap a learning language.
 * Removing an already-selected language is immediate; adding a new one first
 * asks for its CEFR level, and the language is saved only once the level is
 * confirmed (see handleSetLearnLevelCallback).
 */
export async function handleSetLearnToggleCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const code = data.replace("set:learn:", "");

  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang = (isSupported(iLang) ? iLang : "en") as SupportedLang;
  const nativeLang = settings?.nativeLang ?? "en";
  const selected = [...(settings?.learningLangs ?? [])];

  const idx = selected.indexOf(code);
  if (idx >= 0) {
    // Already a learning language → remove it immediately.
    selected.splice(idx, 1);
    await ctx.services.userRepository.updateLearningLangs(ctx.user.id, selected);
    logEvent("settings.learning_lang_removed", { langCode: code, learningLangs: selected });
    await ctx.answerCallbackQuery({
      text: t("langRemoved", lang, { lang: ctx.services.languageCache.getLangDisplay(code) }),
    });
    const kb = buildLearningKeyboard(ctx, selected, nativeLang, lang);
    await editMessageReplyMarkupOrIgnore(ctx, { reply_markup: kb });
    return;
  }

  if (selected.length >= MAX_LEARNING_LANGS) {
    await ctx.answerCallbackQuery({
      text: t("maxLangsReached", lang, { max: MAX_LEARNING_LANGS }),
      show_alert: true,
    });
    return;
  }

  // New language → ask for the proficiency level before saving.
  await ctx.answerCallbackQuery();
  const langName = ctx.services.languageCache.getLangDisplay(code);
  const levelPrompt = `${t("chooseProficiencyLevel", lang, { lang: langName })}\n${t("levelTargetHint", lang)}`;
  await editMessageTextOrReply(ctx, levelPrompt, {
    reply_markup: buildLevelKeyboard(code, lang),
    parse_mode: "HTML",
  });
}

/** set:learn:lvl:{code}:{level} — confirm level and save the new learning language. */
export async function handleSetLearnLevelCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const [, , , code, level] = data.split(":");

  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const iLang = settings?.interfaceLang ?? "en";
  const lang = (isSupported(iLang) ? iLang : "en") as SupportedLang;
  const nativeLang = settings?.nativeLang ?? "en";
  const selected = [...(settings?.learningLangs ?? [])];

  if (!code || !level) {
    await ctx.answerCallbackQuery();
    return;
  }

  if (!selected.includes(code)) {
    if (selected.length >= MAX_LEARNING_LANGS) {
      await ctx.answerCallbackQuery({
        text: t("maxLangsReached", lang, { max: MAX_LEARNING_LANGS }),
        show_alert: true,
      });
      return;
    }
    if (!(await isValidLanguageWrite(ctx, { learningLangs: [...selected, code] }))) {
      await ctx.answerCallbackQuery();
      return;
    }
    selected.push(code);
    await ctx.services.userRepository.updateLearningLangs(ctx.user.id, selected);
  }
  await ctx.services.userRepository.setLanguageLevel(ctx.user.id, code, level);
  logEvent("settings.learning_lang_added", { langCode: code, level, learningLangs: selected });

  await ctx.answerCallbackQuery({
    text: t("langAdded", lang, { lang: ctx.services.languageCache.getLangDisplay(code) }),
  });
  await editMessageTextOrReply(ctx, t("settingsChooseLearning", lang), {
    reply_markup: buildLearningKeyboard(ctx, selected, nativeLang, lang),
    parse_mode: "HTML",
  });
}

/** set:interface — show interface language picker */
export async function handleSetInterfaceCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const kb = new InlineKeyboard();
  for (const l of ctx.services.languageCache.getSupportedLangs()) {
    kb.text(ctx.services.languageCache.getLangDisplay(l.code), `set:iface:${l.code}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:back").row();

  await editMessageTextOrReply(ctx, t("settingsChooseInterface", lang), {
    reply_markup: kb,
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** set:iface:{code} — select an interface language */
export async function handleSetIfaceSelectCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const code = data.replace("set:iface:", "");
  if (!(await isValidLanguageWrite(ctx, { interfaceLang: code }))) {
    await ctx.answerCallbackQuery();
    return;
  }

  await ctx.services.userRepository.updateInterfaceLang(ctx.user.id, code);
  logEvent("settings.interface_lang_changed", { to: code });

  const newLang = (isSupported(code) ? code : "en") as SupportedLang;
  await ctx.answerCallbackQuery({
    text: t("settingsInterfaceUpdated", newLang, { lang: ctx.services.languageCache.getLangDisplay(code) }),
  });

  const chatId = ctx.from?.id;
  if (chatId) {
    await setUserCommands(ctx.api, chatId, newLang);
  }

  await showLangGroupMenu(ctx);
}

/** set:notif — show notification sub-menu */
export async function handleSetNotifCallback(ctx: BotContext): Promise<void> {
  await showNotifSubMenu(ctx);
  await ctx.answerCallbackQuery();
}

/** set:notif:toggle — enable/disable notifications */
export async function handleSetNotifToggleCallback(ctx: BotContext): Promise<void> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  // Mirrors the schema default, so the first tap on a row that somehow has no
  // settings yet turns notifications OFF rather than re-enabling what is on.
  const currentEnabled = settings?.notificationEnabled ?? true;
  const newEnabled = !currentEnabled;

  const prefs: { notificationEnabled: boolean; notificationTimes?: string[] } = {
    notificationEnabled: newEnabled,
  };

  // Seed the admin-managed default the first time someone turns notifications on
  // without a schedule. An empty list means "not configured" — this is the only
  // place it is ever filled in automatically, and only when it is empty, so a
  // time the user picked is never overwritten. The settings read happens INSIDE
  // this branch on purpose: it keeps toggle-off free of a settings round trip.
  if (newEnabled && (settings?.notificationTimes?.length ?? 0) === 0) {
    const defaults = await ctx.services.settings.getNotificationDefaults();
    // Canonicalize rather than trusting the stored string: getWithFallback heals
    // *missing* keys only, so a present-but-malformed admin value would otherwise
    // land in user data verbatim.
    prefs.notificationTimes = [formatNotificationTime(parseNotificationMinutes(defaults.defaultTime))];
  }

  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, prefs);
  logEvent("settings.notifications_toggled", { from: currentEnabled, to: newEnabled });

  const lang = await getLang(ctx);
  await ctx.answerCallbackQuery({
    text: newEnabled ? t("settingsNotifEnabled", lang) : t("settingsNotifDisabled", lang),
  });
  await showNotifSubMenu(ctx);
}

/** Build the multi-select 30-min grid, marking currently-selected slots with ✅ */
function buildNotifTimesKeyboard(selected: Set<number>, lang: SupportedLang): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (let slot = 0; slot < 48; slot++) {
    const totalMinutes = slot * 30;
    // Unselected slots carry no marker: they used to show a time-of-day emoji, which put
    // 48 icons on one screen to say something the time already said.
    const prefix = selected.has(totalMinutes) ? "✅ " : "";
    const label = `${prefix}${formatNotificationTime(totalMinutes)}`;
    kb.text(label, `set:notif:time:${totalMinutes}`);
    if ((slot + 1) % 4 === 0) kb.row();
  }
  kb.row();
  kb.text(t("done", lang), "set:notif").row();
  return kb;
}

/** set:notif:time — show the multi-select notification time grid */
export async function handleSetNotifTimeCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const selected = new Set((settings?.notificationTimes ?? []).map(parseNotificationMinutes));

  await editMessageTextOrReply(ctx, t("settingsNotifChooseTimes", lang), {
    reply_markup: buildNotifTimesKeyboard(selected, lang),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** set:notif:time:{minutes} — toggle a notification time on/off (multi-select) */
export async function handleSetNotifTimeSelectCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const minutesStr = data.replace("set:notif:time:", "");
  const totalMinutes = Number.parseInt(minutesStr, 10);
  const lang = await getLang(ctx);

  if (Number.isNaN(totalMinutes) || totalMinutes < 0 || totalMinutes > 23 * 60 + 30) {
    await ctx.answerCallbackQuery({ text: "Invalid time", show_alert: true });
    return;
  }

  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const selected = new Set((settings?.notificationTimes ?? []).map(parseNotificationMinutes));
  const timeStr = formatNotificationTime(totalMinutes);

  if (selected.has(totalMinutes)) {
    // Refuse to empty the schedule. An empty list means "not configured", so the
    // next toggle off→on would seed the admin default — scheduling the user at a
    // time they never picked. Auto-disabling notifications instead would park
    // them in exactly that state, so the guard refuses rather than disables, and
    // points at the toggle that already exists. This must run BEFORE the
    // `answerCallbackQuery` below: Telegram accepts one answer per query, so
    // answering twice would show "Removed 08:00" for a slot that was kept.
    if (selected.size === 1) {
      await ctx.answerCallbackQuery({ text: t("settingsNotifTimesMin", lang), show_alert: true });
      return;
    }
    selected.delete(totalMinutes);
    await ctx.answerCallbackQuery({ text: t("settingsNotifTimeRemoved", lang, { time: timeStr }) });
  } else if (selected.size >= MAX_NOTIFICATION_TIMES) {
    await ctx.answerCallbackQuery({
      text: t("settingsNotifTimesMax", lang, { max: MAX_NOTIFICATION_TIMES }),
      show_alert: true,
    });
    return;
  } else {
    selected.add(totalMinutes);
    await ctx.answerCallbackQuery({ text: t("settingsNotifTimeAdded", lang, { time: timeStr }) });
  }

  const times = [...selected].sort((a, b) => a - b).map(formatNotificationTime);
  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, { notificationTimes: times });
  logEvent("settings.notification_times_changed", { times });

  await editMessageReplyMarkupOrIgnore(ctx, { reply_markup: buildNotifTimesKeyboard(selected, lang) });
}

/** set:notif:type — show notification type picker */
export async function handleSetNotifTypeCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const kb = new InlineKeyboard();
  for (const type of NOTIFICATION_TYPES) {
    kb.text(notifTypeLabel(type, lang), `set:notif:type:${type}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:notif:back").row();

  await editMessageTextOrReply(ctx, t("settingsNotifChooseType", lang), {
    reply_markup: kb,
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** set:notif:type:{type} — select a notification type */
export async function handleSetNotifTypeSelectCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const type = data.replace("set:notif:type:", "");

  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, {
    notificationType: type as NotificationType,
  });
  logEvent("settings.notification_type_changed", { to: type });

  const lang = await getLang(ctx);
  await ctx.answerCallbackQuery({
    text: t("settingsNotifType", lang, { type: notifTypeLabel(type, lang) }),
  });
  await showNotifSubMenu(ctx);
}

/** set:notif:batch — how many cards one notification brings */
export async function handleSetNotifBatchCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const current = settings?.notificationBatchSize ?? DEFAULT_NOTIFICATION_BATCH_SIZE;
  const kb = new InlineKeyboard();
  for (const size of NOTIFICATION_BATCH_SIZES) {
    kb.text(size === current ? `✅ ${size}` : String(size), `set:notif:batch:${size}`);
  }
  kb.row()
    .text(`⬅️ ${t("back", lang)}`, "set:notif")
    .row();

  await editMessageTextOrReply(ctx, t("settingsNotifBatchPrompt", lang), { reply_markup: kb, parse_mode: "HTML" });
  await ctx.answerCallbackQuery();
}

/** set:notif:batch:{size} — only an offered size is stored; a forged one just re-shows the screen. */
export async function handleSetNotifBatchSelectCallback(ctx: BotContext): Promise<void> {
  const size = Number((ctx.callbackQuery?.data ?? "").replace("set:notif:batch:", ""));
  if (!isNotificationBatchSize(size)) {
    await ctx.answerCallbackQuery();
    await showNotifSubMenu(ctx);
    return;
  }

  const previous = (await ctx.services.userRepository.getSettings(ctx.user.id))?.notificationBatchSize ?? null;
  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, { notificationBatchSize: size });
  logEvent("settings.notification_batch_size_changed", { from: previous, to: size });

  const lang = await getLang(ctx);
  await ctx.answerCallbackQuery({ text: t("settingsNotifBatch", lang, { count: size }) });
  await showNotifSubMenu(ctx);
}

/** set:notif:tz — prompt for timezone input */
export async function handleSetNotifTzCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const commonTz = [
    "UTC",
    "Europe/London",
    "Europe/Berlin",
    "Europe/Prague",
    "Europe/Moscow",
    "America/New_York",
    "America/Chicago",
    "America/Los_Angeles",
    "Asia/Tokyo",
    "Asia/Shanghai",
  ];
  const kb = new InlineKeyboard();
  for (const tz of commonTz) {
    kb.text(tz, `set:notif:tz:${tz}`).row();
  }
  kb.text(`⬅️ ${t("back", lang)}`, "set:notif:back").row();

  await editMessageTextOrReply(ctx, t("settingsNotifChooseTimezone", lang), {
    reply_markup: kb,
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/** set:notif:tz:{timezone} — select a timezone */
export async function handleSetNotifTzSelectCallback(ctx: BotContext): Promise<void> {
  const data = ctx.callbackQuery?.data ?? "";
  const timezone = data.replace("set:notif:tz:", "");

  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    await ctx.answerCallbackQuery({
      text: "Invalid timezone",
      show_alert: true,
    });
    return;
  }

  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  await ctx.services.userRepository.updateSettings(ctx.user.id, {
    interfaceLang: settings?.interfaceLang ?? "en",
    nativeLang: settings?.nativeLang ?? "en",
    learningLangs: settings?.learningLangs ?? [],
    ...moveToTimezone(settings, timezone),
    activeMode: settings?.activeMode ?? "translate",
  });
  logEvent("settings.timezone_changed", { from: settings?.timezone ?? null, to: timezone });

  const lang = await getLang(ctx);
  await ctx.answerCallbackQuery({
    text: t("settingsNotifTimezone", lang, { timezone }),
  });
  await showNotifSubMenu(ctx);
}

/** set:notif:context — prompt user to send context text */
export async function handleSetNotifContextCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const currentContext = settings?.notificationContext ?? null;

  ctx.session.awaitingNotifContext = true;

  const kb = new InlineKeyboard();
  kb.text(t("settingsNotifContextCancel", lang), "set:notif:context:cancel").row();

  await editMessageTextOrReply(
    ctx,
    t("settingsNotifContextPrompt", lang, {
      current: currentContext || t("settingsNotifContextNotSet", lang),
    }),
    { reply_markup: kb, parse_mode: "HTML" },
  );
  await ctx.answerCallbackQuery();
}

/** set:notif:context:cancel — cancel context editing */
export async function handleSetNotifContextCancelCallback(ctx: BotContext): Promise<void> {
  ctx.session.awaitingNotifContext = false;
  await showNotifSubMenu(ctx);
  await ctx.answerCallbackQuery();
}

/** Handle text input when awaiting notification context */
export async function handleNotifContextTextInput(ctx: BotContext): Promise<void> {
  const text = ctx.message?.text?.trim();
  if (!text) return;

  ctx.session.awaitingNotifContext = false;

  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, {
    notificationContext: text,
  });
  logEvent("settings.notification_context_changed", { context: text });

  const lang = await getLang(ctx);
  await ctx.reply(t("settingsNotifContextSaved", lang, { context: text }), { parse_mode: "HTML" });
  await showNotifSubMenu(ctx);
}

/** set:notif:channel:bot — deliver to Telegram again instead of the web app */
export async function handleSetNotifChannelBotCallback(ctx: BotContext): Promise<void> {
  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, { notificationChannel: "bot" });
  logEvent("settings.notification_channel_changed", { to: "bot", via: "bot" });
  const lang = await getLang(ctx);
  await ctx.answerCallbackQuery({ text: t("settingsNotifChannelToBot", lang) });
  await showNotifSubMenu(ctx);
}

async function setNews(ctx: BotContext, newsEnabled: boolean): Promise<void> {
  await ctx.services.notificationRepository.updatePrefs(ctx.user.id, { newsEnabled });
  logEvent("settings.news_toggled", { to: newsEnabled, via: "bot" });
  await ctx.answerCallbackQuery({ text: t(newsEnabled ? "settingsNewsOn" : "settingsNewsOff", await getLang(ctx)) });
}

/** set:notif:news — product news on or off */
export async function handleSetNewsToggleCallback(ctx: BotContext): Promise<void> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  await setNews(ctx, settings?.newsEnabled === false);
  await showNotifSubMenu(ctx);
}

/** news:off — the button under every announcement. The news stays readable; only the button goes, as the answer. */
export async function handleNewsOffCallback(ctx: BotContext): Promise<void> {
  await setNews(ctx, false);
  await editMessageReplyMarkupOrIgnore(ctx);
}

/** set:notif:back — return to settings main menu from notif sub-menu */
export async function handleSetNotifBackCallback(ctx: BotContext): Promise<void> {
  await renderSettingsInPlace(ctx);
  await ctx.answerCallbackQuery();
}

/** set:lang — open the language sub-menu */
export async function handleSetLangGroupCallback(ctx: BotContext): Promise<void> {
  await showLangGroupMenu(ctx);
  await ctx.answerCallbackQuery();
}

/** set:back — return from a language picker to the language sub-menu */
export async function handleSetBackCallback(ctx: BotContext): Promise<void> {
  await showLangGroupMenu(ctx);
  await ctx.answerCallbackQuery();
}

/** set:root — return to the settings root from a sub-menu */
export async function handleSetRootCallback(ctx: BotContext): Promise<void> {
  await renderSettingsInPlace(ctx);
  await ctx.answerCallbackQuery();
}

/**
 * The card-front screen. The preview is the user's own latest word rather than a
 * fixture: a stock example cannot show whether *their* words carry a hint yet.
 */
function cardTemplateOrigin(ctx: BotContext): CardTemplateOrigin {
  return ctx.callbackQuery?.data?.endsWith(CARD_TEMPLATE_FROM_NOTIFICATIONS) ? "notifications" : "templates";
}

async function showCardTemplateMenu(ctx: BotContext, fields: CardFrontFields): Promise<void> {
  const lang = await getLang(ctx);
  const [latest] = await ctx.services.vocabularyRepository.findByUserPaginated(ctx.user.id, 0, 1);
  const preview = latest
    ? renderCardFront(
        {
          original: latest.original,
          emoji: latest.emoji,
          sourceLang: makeLangCodeResolver(ctx)(latest.sourceLangId),
          sourceUsage: latest.sourceUsage,
        },
        fields,
      )
    : undefined;
  await editMessageTextOrReply(ctx, buildCardTemplateText(lang, preview), {
    reply_markup: buildCardTemplateKeyboard(lang, fields, cardTemplateOrigin(ctx)),
    parse_mode: "HTML",
  });
}

/**
 * set:card — what a card's front shows, in `/review` and in a word notification alike.
 * Also answers `set:ntpl` and its toggles, the notification template's buttons still in
 * chat history from before notifications became cards.
 */
export async function handleSetCardCallback(ctx: BotContext): Promise<void> {
  await showCardTemplateMenu(ctx, await ctx.services.cardTemplateRepository.getFields(ctx.user.id));
  await ctx.answerCallbackQuery();
}

export const CARD_TEMPLATE_PATTERN = /^set:card(?::n)?$/;

export const CARD_TOGGLE_PATTERN = /^set:card:t:(\w+)(?::n)?$/;

/** set:card:t:{field} — flip one front option; stateless, so an old screen's tap still lands */
export async function handleSetCardToggleCallback(ctx: BotContext): Promise<void> {
  const field = ctx.match?.[1];
  if (!field || !isCardFrontField(field)) {
    await ctx.answerCallbackQuery();
    return;
  }
  const current = await ctx.services.cardTemplateRepository.getFields(ctx.user.id);
  const fields = await ctx.services.cardTemplateRepository.setField(ctx.user.id, field, !current[field]);
  await showCardTemplateMenu(ctx, fields);
  await ctx.answerCallbackQuery();
}

/** set:tpls — the templates sub-menu: translation and card */
export async function handleSetTemplatesCallback(ctx: BotContext): Promise<void> {
  const lang = await getLang(ctx);
  await editMessageTextOrReply(ctx, t("settingsTemplatesTitle", lang), {
    reply_markup: buildTemplatesKeyboard(lang),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

/**
 * set:tpl / set:plan / set:changes — hand off to a screen that owns its own message.
 *
 * The settings message is dismissed first: each of these answers with a full screen of
 * its own, and leaving a live settings keyboard above it invites a tap back into a menu
 * the user has already left.
 */
export async function handleSetTemplateCallback(ctx: BotContext): Promise<void> {
  await dismissSettings(ctx);
  await handleTemplateCommand(ctx);
}

export async function handleSetPlanCallback(ctx: BotContext): Promise<void> {
  await dismissSettings(ctx);
  // Distinguished from the `cta` origin: this reader went looking for the prices
  // rather than being sent here by a refusal, which is a different intent.
  trackProductEvent(ctx, "paywall.shown", "settings");
  await sendUpgradeScreen(ctx);
}

export async function handleSetChangesCallback(ctx: BotContext): Promise<void> {
  await dismissSettings(ctx);
  await changesCommand(ctx);
}

async function dismissSettings(ctx: BotContext): Promise<void> {
  await ctx.answerCallbackQuery();
  await dismissMenuMessage(ctx);
}

/** set:close — dismiss the settings menu */
export async function handleSetCloseCallback(ctx: BotContext): Promise<void> {
  await dismissMenuMessage(ctx);
  await ctx.answerCallbackQuery();
}
