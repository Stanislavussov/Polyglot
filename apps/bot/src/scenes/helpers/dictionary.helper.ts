import { InlineKeyboard } from "grammy";
/**
 * Dictionary callback handlers — dict:* callbacks for dictionary browsing.
 */

import type {
  DictionaryListOptions,
  SupportedLang,
  VocabularyDictionaryWithCount,
  VocabularyEntryWithTranslations,
} from "@polyglot/core";
import {
  acceptDictionaryName,
  enrichTrace,
  errorFields,
  isSupported,
  languageOrderFromSettings,
  logEvent,
  MAX_DICTIONARY_NAME_LENGTH,
  type RewardId,
  resolveOutputConfig,
  resolveTemplate,
  syncSharedDictionary,
  t,
  translate,
  wordLeftDictionary,
} from "@polyglot/core";
import { esc } from "../../renderers/card-sections.js";
import {
  buildDeleteConfirmKeyboard,
  buildDictionaryChoiceKeyboard,
  buildDictionaryDeleteConfirmKeyboard,
  buildDictionaryEntryKeyboard,
  buildDictionaryListKeyboard,
  buildDictionaryNamePromptKeyboard,
  buildDictionaryRemovedKeyboard,
  buildDictionarySearchPromptKeyboard,
  buildDictionarySwitcherKeyboard,
  DICTIONARY_PAGE_SIZE,
  renderDictionaryEntry,
  renderDictionaryList,
  renderDictionarySwitcher,
} from "../../renderers/dictionary.renderer.js";
import { renderTranslation } from "../../renderers/translation.renderer.js";
import type { BotContext } from "../../types.js";
import { resolveDefaultAIModel } from "../../utils/ai-model.js";
import { ensureAiQuota, recordAiUsage } from "../../utils/ai-quota.js";
import { makeLangCodeResolver, resolveLanguageOrder } from "../../utils/language-order.js";
import { isUserFacingTimeout, LONG_OP_TIMEOUT_MS, withTimeout } from "../../utils/long-op.js";
import { editMessageTextOrReply } from "./edit-message.helper.js";
import { canPublishWordPack } from "./word-pack.helper.js";
import { removeWord, restoreWord } from "./word-removal.js";

const MAX_SEARCH_QUERY_LENGTH = 64;

async function getUserLang(ctx: BotContext): Promise<SupportedLang> {
  const settings = await ctx.services.userRepository.getSettings(ctx.user.id);
  const lang = settings?.interfaceLang;

  return lang && isSupported(lang) ? lang : "en";
}

function parsePositiveInteger(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) || parsed < 1 ? null : parsed;
}

async function answerNoResults(ctx: BotContext): Promise<void> {
  const lang = await getUserLang(ctx);
  await ctx.answerCallbackQuery({ text: t("noResults", lang) });
}

async function getOwnedEntry(ctx: BotContext, entryId: number) {
  const entry = await ctx.services.vocabularyRepository.findById(entryId);
  if (!entry || entry.userId !== ctx.user.id || !entry.isActive) return null;
  return entry;
}

async function getOwnedDictionary(ctx: BotContext, dictionaryId: number) {
  return ctx.services.vocabularyDictionaryRepository.findOwnedById(ctx.user.id, dictionaryId);
}

/** The query belongs to the dictionary it was typed in; a stale message of another one must not inherit it. */
function listViewFor(ctx: BotContext, dictionaryId: number): DictionaryListOptions {
  const state = ctx.session.dictionary;
  return {
    sort: state?.sort,
    search: state?.dictionaryId === dictionaryId ? state.search : undefined,
  };
}

/** Every writer goes through here so the query never follows the user into another dictionary. */
function rememberDictionaryContext(ctx: BotContext, dictionaryId: number, currentPage: number): void {
  const state = ctx.session.dictionary;
  ctx.session.dictionary = {
    ...(state ?? {}),
    currentPage,
    dictionaryId,
    search: state?.dictionaryId === dictionaryId ? state.search : undefined,
  };
}

/** Returns false when the dictionary is gone — the callback has then already been answered. */
async function showDictionaryList(ctx: BotContext, dictionaryId: number, page: number): Promise<boolean> {
  const lang = await getUserLang(ctx);
  const dictionary = await getOwnedDictionary(ctx, dictionaryId);
  if (!dictionary) {
    await answerNoResults(ctx);
    return false;
  }

  const view = listViewFor(ctx, dictionary.id);
  const total = await ctx.services.vocabularyRepository.countByUser(ctx.user.id, dictionary.id, view.search);
  const totalPages = Math.max(1, Math.ceil(total / DICTIONARY_PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const offset = (safePage - 1) * DICTIONARY_PAGE_SIZE;
  const entries = await ctx.services.vocabularyRepository.findByUserPaginated(
    ctx.user.id,
    offset,
    DICTIONARY_PAGE_SIZE,
    dictionary.id,
    view,
  );

  const text = renderDictionaryList(
    entries,
    safePage,
    totalPages,
    total,
    lang,
    makeLangCodeResolver(ctx),
    await resolveLanguageOrder(ctx),
    dictionary.name,
    view.search,
  );
  const kb = buildDictionaryListKeyboard(
    entries,
    safePage,
    totalPages,
    lang,
    dictionary.id,
    view,
    canPublishWordPack(ctx.user.audienceGroup),
  );

  // A text message has no callback message to edit, so search results arrive as a new message.
  if (ctx.callbackQuery) {
    await editMessageTextOrReply(ctx, text, { parse_mode: "HTML", reply_markup: kb });
  } else {
    await ctx.reply(text, { parse_mode: "HTML", reply_markup: kb });
  }

  rememberDictionaryContext(ctx, dictionary.id, safePage);
  return true;
}

async function showSwitcher(ctx: BotContext): Promise<void> {
  const lang = await getUserLang(ctx);
  const dictionaries = await ctx.services.vocabularyDictionaryRepository.listByUser(ctx.user.id);
  const text = renderDictionarySwitcher(dictionaries, lang);
  const kb = buildDictionarySwitcherKeyboard(dictionaries, lang);

  await editMessageTextOrReply(ctx, text, { parse_mode: "HTML", reply_markup: kb });
}

function validateDictionaryName(
  ctx: BotContext,
  name: string,
  dictionaries: VocabularyDictionaryWithCount[],
  currentDictionaryId?: number,
): string | null {
  const normalized = ctx.services.vocabularyDictionaryRepository.normalizeName(name);
  return acceptDictionaryName(normalized, dictionaries, currentDictionaryId);
}

async function handleSearchQueryInput(ctx: BotContext, dictionaryId: number | undefined, text: string): Promise<void> {
  ctx.session.dictionaryWizard = undefined;
  if (!dictionaryId || !(await getOwnedDictionary(ctx, dictionaryId))) {
    await ctx.reply(t("dictionarySessionExpired", await getUserLang(ctx)));
    return;
  }

  const search = text.trim().slice(0, MAX_SEARCH_QUERY_LENGTH);
  // Length only: the query is the user's own vocabulary.
  logEvent("dictionary.searched", { dictionaryId, queryLength: search.length });
  ctx.session.dictionary = { ...(ctx.session.dictionary ?? {}), currentPage: 1, dictionaryId, search };
  await showDictionaryList(ctx, dictionaryId, 1);
}

export async function handleDictionaryTextInput(ctx: BotContext): Promise<void> {
  const wizard = ctx.session.dictionaryWizard;
  const text = ctx.message?.text;
  if (!wizard || !text) return;

  if (wizard.action === "search") {
    await handleSearchQueryInput(ctx, wizard.dictionaryId, text);
    return;
  }

  const lang = await getUserLang(ctx);
  const dictionaries = await ctx.services.vocabularyDictionaryRepository.listByUser(ctx.user.id);
  const name = validateDictionaryName(ctx, text, dictionaries, wizard.dictionaryId);

  if (!name) {
    await ctx.reply(t("dictionaryNameInvalid", lang, { max: MAX_DICTIONARY_NAME_LENGTH }));
    return;
  }

  if (wizard.action === "create") {
    const dictionary = await ctx.services.vocabularyDictionaryRepository.create(ctx.user.id, name);
    logEvent("dictionary.created", { dictionaryId: dictionary.id, nameLength: name.length });
    ctx.session.dictionaryWizard = undefined;
    await ctx.reply(t("dictionaryCreated", lang, { name: dictionary.name }));
    await showDictionaryList(ctx, dictionary.id, 1);
    return;
  }

  if (!wizard.dictionaryId) {
    ctx.session.dictionaryWizard = undefined;
    await ctx.reply(t("dictionarySessionExpired", lang));
    return;
  }

  const renamed = await ctx.services.vocabularyDictionaryRepository.rename(ctx.user.id, wizard.dictionaryId, name);
  ctx.session.dictionaryWizard = undefined;
  if (!renamed) {
    await ctx.reply(t("dictionarySessionExpired", lang));
    return;
  }

  logEvent("dictionary.renamed", { dictionaryId: renamed.id, nameLength: name.length });
  await ctx.reply(t("dictionaryRenamed", lang, { name: renamed.name }));
  await showDictionaryList(ctx, renamed.id, ctx.session.dictionary?.currentPage ?? 1);
}

export async function handleDictPage(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]) ?? ctx.session.dictionary?.dictionaryId;
  const page = parsePositiveInteger(parts[3]);
  if (!dictionaryId || !page) return void ctx.answerCallbackQuery();

  if (await showDictionaryList(ctx, dictionaryId, page)) await ctx.answerCallbackQuery();
}

export async function handleDictView(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]) ?? ctx.session.dictionary?.dictionaryId;
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]) ?? ctx.session.dictionary?.currentPage ?? 1;

  if (!dictionaryId || !entryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const [entry, dictionary] = await Promise.all([getOwnedEntry(ctx, entryId), getOwnedDictionary(ctx, dictionaryId)]);
  if (!entry || !dictionary) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  const belongs = await ctx.services.vocabularyDictionaryRepository.entryBelongsToDictionary(entryId, dictionaryId);
  if (!belongs) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  await showDictionaryEntry(ctx, entry, dictionaryId, page, lang);
  await ctx.answerCallbackQuery();
}

async function showDictionaryEntry(
  ctx: BotContext,
  entry: VocabularyEntryWithTranslations,
  dictionaryId: number,
  page: number,
  lang: SupportedLang,
): Promise<void> {
  const order = await resolveLanguageOrder(ctx);
  const text = renderDictionaryEntry(entry, makeLangCodeResolver(ctx), lang, order);
  const hasTranslations = entry.translations.length > 0;
  const kb = buildDictionaryEntryKeyboard(entry.id, page, lang, dictionaryId, { hasTranslations });

  await editMessageTextOrReply(ctx, text, { parse_mode: "HTML", reply_markup: kb });
  rememberDictionaryContext(ctx, dictionaryId, page);
}

export async function handleDictDelete(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]) ?? ctx.session.dictionary?.dictionaryId;
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]) ?? ctx.session.dictionary?.currentPage ?? 1;

  if (!dictionaryId || !entryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const entry = await getOwnedEntry(ctx, entryId);
  if (!entry) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  const text = t("dictionaryDeleteConfirm", lang, { word: esc(entry.original) });
  const kb = buildDeleteConfirmKeyboard(entryId, page, lang, dictionaryId);

  await editMessageTextOrReply(ctx, text, { parse_mode: "HTML", reply_markup: kb });
  rememberDictionaryContext(ctx, dictionaryId, page);
  await ctx.answerCallbackQuery();
}

async function tellRewards(ctx: BotContext, rewards: readonly RewardId[]): Promise<void> {
  const lang = await getUserLang(ctx);
  const name = rewards.map((reward) => t(`web.rewards.item.${reward}`, lang)).join(", ");
  await ctx.reply(t("rewardEarned", lang, { name }), {
    ...(ctx.webAppOrigin && {
      reply_markup: new InlineKeyboard().url(t("rewardOpen", lang), `${ctx.webAppOrigin}/progress/`),
    }),
  });
}

/** Words put into a shared dictionary reach its other members; the learner here does not wait for them. */
async function shareNewWords(ctx: BotContext, dictionaryId: number): Promise<void> {
  const sync = await syncSharedDictionary(ctx.services, dictionaryId);
  const rewards = sync?.rewards.get(ctx.user.id) ?? [];
  if (rewards.length > 0) await tellRewards(ctx, rewards);
  sync?.delivered.catch((error: unknown) => {
    logEvent("shared_dictionary.delivery_failed", { dictionaryId, reason: String(error) }, "warn");
  });
}

export async function handleDictConfirmDelete(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]) ?? ctx.session.dictionary?.dictionaryId;
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]) ?? 1;

  if (!dictionaryId || !entryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const entry = await getOwnedEntry(ctx, entryId);
  if (!entry) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  const memberships = await ctx.services.vocabularyDictionaryRepository.listEntryDictionaries(ctx.user.id, entryId);
  const livesElsewhere = memberships.some((dictionary) => dictionary.id !== dictionaryId);
  await wordLeftDictionary(ctx.services, ctx.user.id, dictionaryId, entryId);
  if (livesElsewhere) {
    await ctx.services.vocabularyDictionaryRepository.removeEntry(dictionaryId, entryId);
  } else {
    // The membership stays on purpose: bringing the word back is then a flag flip
    // that returns it to this very dictionary, as from a notification or a deck.
    await removeWord(ctx, entryId, "dictionary");
  }
  // `wordRemoved` distinguishes "left this list" from "left the dictionary altogether".
  logEvent("dictionary.entry_removed", { dictionaryId, entryId, wordRemoved: !livesElsewhere });

  await editMessageTextOrReply(ctx, t("notifRemoved", lang, { word: esc(entry.original) }), {
    parse_mode: "HTML",
    reply_markup: buildDictionaryRemovedKeyboard(entryId, page, lang, dictionaryId),
  });
  rememberDictionaryContext(ctx, dictionaryId, page);
  await ctx.answerCallbackQuery({ text: t("wordDeleted", lang) });
}

/** dict:restore — undo of a confirmed delete, from the screen that delete left behind. */
export async function handleDictRestore(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]);
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]) ?? 1;

  if (!dictionaryId || !entryId || !(await getOwnedDictionary(ctx, dictionaryId))) {
    await answerNoResults(ctx);
    return;
  }

  // False for a word that only left this dictionary: it never stopped being live,
  // and the ownership check below covers it as well as a restored one.
  await restoreWord(ctx, entryId, "dictionary");
  const entry = await getOwnedEntry(ctx, entryId);
  if (!entry) {
    await answerNoResults(ctx);
    return;
  }

  await ctx.services.vocabularyDictionaryRepository.addEntry(dictionaryId, entryId);
  await shareNewWords(ctx, dictionaryId);
  const lang = await getUserLang(ctx);
  await showDictionaryEntry(ctx, entry, dictionaryId, page, lang);
  await ctx.answerCallbackQuery({ text: t("wordRestored", lang) });
}

export async function handleDictList(ctx: BotContext): Promise<void> {
  await showSwitcher(ctx);
  await ctx.answerCallbackQuery();
}

function clearSearch(ctx: BotContext): void {
  if (ctx.session.dictionary) ctx.session.dictionary = { ...ctx.session.dictionary, search: undefined };
}

export async function handleDictOpen(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId) {
    await answerNoResults(ctx);
    return;
  }
  clearSearch(ctx);
  if (await showDictionaryList(ctx, dictionaryId, 1)) await ctx.answerCallbackQuery();
}

export async function handleDictSearch(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId || !(await getOwnedDictionary(ctx, dictionaryId))) {
    await answerNoResults(ctx);
    return;
  }
  const lang = await getUserLang(ctx);
  ctx.session.dictionaryWizard = { action: "search", dictionaryId };
  await editMessageTextOrReply(ctx, t("dictionarySearchPrompt", lang), {
    reply_markup: buildDictionarySearchPromptKeyboard(lang, dictionaryId),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

export async function handleDictSearchClear(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId) {
    await answerNoResults(ctx);
    return;
  }
  clearSearch(ctx);
  if (await showDictionaryList(ctx, dictionaryId, 1)) await ctx.answerCallbackQuery();
}

export async function handleDictSort(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]);
  const sort = parts[3] === "alpha" ? "alpha" : parts[3] === "recent" ? "recent" : null;
  if (!dictionaryId || !sort) {
    await answerNoResults(ctx);
    return;
  }
  ctx.session.dictionary = { ...(ctx.session.dictionary ?? {}), currentPage: 1, sort };
  if (await showDictionaryList(ctx, dictionaryId, 1)) await ctx.answerCallbackQuery();
}

export async function handleDictCreate(ctx: BotContext): Promise<void> {
  const lang = await getUserLang(ctx);
  ctx.session.dictionaryWizard = {
    action: "create",
    msgId: ctx.callbackQuery?.message?.message_id,
  };
  await editMessageTextOrReply(ctx, t("dictionaryCreatePrompt", lang), {
    reply_markup: buildDictionaryNamePromptKeyboard(lang),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

export async function handleDictRename(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId) {
    await answerNoResults(ctx);
    return;
  }
  const dictionary = await getOwnedDictionary(ctx, dictionaryId);
  if (!dictionary) {
    await answerNoResults(ctx);
    return;
  }
  const lang = await getUserLang(ctx);
  ctx.session.dictionaryWizard = {
    action: "rename",
    dictionaryId,
    msgId: ctx.callbackQuery?.message?.message_id,
  };
  await editMessageTextOrReply(ctx, t("dictionaryRenamePrompt", lang, { name: esc(dictionary.name) }), {
    reply_markup: buildDictionaryNamePromptKeyboard(lang),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

export async function handleDictDeleteDictionary(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId) {
    await answerNoResults(ctx);
    return;
  }
  const dictionary = await getOwnedDictionary(ctx, dictionaryId);
  if (!dictionary || dictionary.isDefault) {
    await answerNoResults(ctx);
    return;
  }
  const lang = await getUserLang(ctx);
  await editMessageTextOrReply(ctx, t("dictionaryDeleteCollectionConfirm", lang, { name: esc(dictionary.name) }), {
    reply_markup: buildDictionaryDeleteConfirmKeyboard(dictionaryId, lang),
    parse_mode: "HTML",
  });
  await ctx.answerCallbackQuery();
}

export async function handleDictConfirmDeleteDictionary(ctx: BotContext): Promise<void> {
  const dictionaryId = parsePositiveInteger((ctx.callbackQuery?.data ?? "").split(":")[2]);
  if (!dictionaryId) {
    await answerNoResults(ctx);
    return;
  }
  const lang = await getUserLang(ctx);
  const deleted = await ctx.services.vocabularyDictionaryRepository.delete(ctx.user.id, dictionaryId);
  logEvent("dictionary.deleted", { dictionaryId, deleted });
  await ctx.answerCallbackQuery({ text: deleted ? t("wordDeleted", lang) : t("noResults", lang) });
  await showSwitcher(ctx);
}

async function showEntryDictionaryChoices(ctx: BotContext, action: "add" | "move"): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const fromDictionaryId = parsePositiveInteger(parts[2]) ?? ctx.session.dictionary?.dictionaryId;
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]) ?? ctx.session.dictionary?.currentPage ?? 1;
  if (!fromDictionaryId || !entryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const dictionaries =
    action === "add"
      ? await ctx.services.vocabularyDictionaryRepository.listOtherDictionaries(ctx.user.id, entryId)
      : (await ctx.services.vocabularyDictionaryRepository.listByUser(ctx.user.id)).filter(
          (dict) => dict.id !== fromDictionaryId,
        );

  if (dictionaries.length === 0) {
    await ctx.answerCallbackQuery({ text: t("dictionaryNoOtherDictionaries", lang), show_alert: true });
    return;
  }

  const text = action === "add" ? t("dictionaryAddToPrompt", lang) : t("dictionaryMoveToPrompt", lang);
  const kb = buildDictionaryChoiceKeyboard(dictionaries, action, fromDictionaryId, entryId, page, lang);
  await editMessageTextOrReply(ctx, text, { reply_markup: kb, parse_mode: "HTML" });
  await ctx.answerCallbackQuery();
}

export async function handleDictAddMenu(ctx: BotContext): Promise<void> {
  await showEntryDictionaryChoices(ctx, "add");
}

export async function handleDictMoveMenu(ctx: BotContext): Promise<void> {
  await showEntryDictionaryChoices(ctx, "move");
}

export async function handleDictAdd(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const fromDictionaryId = parsePositiveInteger(parts[2]);
  const entryId = parsePositiveInteger(parts[3]);
  const toDictionaryId = parsePositiveInteger(parts[4]);
  const page = parsePositiveInteger(parts[5]) ?? 1;
  if (!fromDictionaryId || !entryId || !toDictionaryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const toDictionary = await getOwnedDictionary(ctx, toDictionaryId);
  const entry = await getOwnedEntry(ctx, entryId);
  if (!toDictionary || !entry) {
    await answerNoResults(ctx);
    return;
  }

  await ctx.services.vocabularyDictionaryRepository.addEntry(toDictionaryId, entryId);
  await shareNewWords(ctx, toDictionaryId);
  logEvent("dictionary.entry_added", { fromDictionaryId, toDictionaryId, entryId });
  await ctx.answerCallbackQuery({ text: t("dictionaryEntryAdded", lang, { name: toDictionary.name }) });
  await showDictionaryList(ctx, fromDictionaryId, page);
}

export async function handleDictMove(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const fromDictionaryId = parsePositiveInteger(parts[2]);
  const entryId = parsePositiveInteger(parts[3]);
  const toDictionaryId = parsePositiveInteger(parts[4]);
  const page = parsePositiveInteger(parts[5]) ?? 1;
  if (!fromDictionaryId || !entryId || !toDictionaryId) {
    await answerNoResults(ctx);
    return;
  }

  const lang = await getUserLang(ctx);
  const toDictionary = await getOwnedDictionary(ctx, toDictionaryId);
  const moved = await ctx.services.vocabularyDictionaryRepository.moveEntry(
    ctx.user.id,
    fromDictionaryId,
    toDictionaryId,
    entryId,
  );
  if (!moved || !toDictionary) {
    await answerNoResults(ctx);
    return;
  }

  await wordLeftDictionary(ctx.services, ctx.user.id, fromDictionaryId, entryId);
  await shareNewWords(ctx, toDictionaryId);
  logEvent("dictionary.entry_moved", { fromDictionaryId, toDictionaryId, entryId });
  await ctx.answerCallbackQuery({ text: t("dictionaryEntryMoved", lang, { name: toDictionary.name }) });
  await showDictionaryList(ctx, fromDictionaryId, page);
}

export async function handleDictClose(ctx: BotContext): Promise<void> {
  ctx.session.dictionary = undefined;
  ctx.session.dictionaryWizard = undefined;
  try {
    await ctx.deleteMessage();
  } catch {
    /* message may already be deleted */
  }
  try {
    await ctx.answerCallbackQuery();
  } catch {
    /* ignore */
  }
}

export async function handleDictNoop(ctx: BotContext): Promise<void> {
  await ctx.answerCallbackQuery();
}

/**
 * Translate a dictionary entry that has no translations.
 * Uses the full translation pipeline (same AI prompts as normal translate mode)
 * to generate translations with synonyms, examples, usage notes etc.
 */
export async function handleDictTranslate(ctx: BotContext): Promise<void> {
  const parts = (ctx.callbackQuery?.data ?? "").split(":");
  const dictionaryId = parsePositiveInteger(parts[2]);
  const entryId = parsePositiveInteger(parts[3]);
  const page = parsePositiveInteger(parts[4]);
  const lang = await getUserLang(ctx);

  if (!dictionaryId || !entryId || !page) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  const userId = ctx.user.id;
  const entry = await getOwnedEntry(ctx, entryId);
  if (!entry) {
    await ctx.answerCallbackQuery({ text: t("noResults", lang) });
    return;
  }

  await ctx.answerCallbackQuery();

  // Meter credits before the paid re-translation (Fable T16).
  const creditCost = await ensureAiQuota(ctx, ctx.user.subscriptionPlan, lang, "dictionaryTranslate");
  if (creditCost === null) {
    return;
  }

  enrichTrace({ feature: "dictionary" });

  // Show loading state in the message itself (persists until translation completes)
  const order = await resolveLanguageOrder(ctx);
  const loadingText = renderDictionaryEntry(entry, makeLangCodeResolver(ctx), lang, order);
  await editMessageTextOrReply(ctx, `${loadingText}\n\n⏳ ${t("videoProcessingStarted", lang)}`, {
    parse_mode: "HTML",
    reply_markup: undefined,
  });

  const settings = await ctx.services.userRepository.getSettings(userId);
  if (!settings) return;

  const sourceLangObj = ctx.services.languageCache.getAllLangs().find((l) => l.id === entry.sourceLangId);
  if (!sourceLangObj) return;

  const targetLangs = settings.learningLangs.filter((l) => l !== sourceLangObj.code);
  if (settings.nativeLang !== sourceLangObj.code && !targetLangs.includes(settings.nativeLang)) {
    targetLangs.push(settings.nativeLang);
  }
  if (targetLangs.length === 0) return;

  try {
    const modelId = await resolveDefaultAIModel(ctx.services.settings, ctx.user.subscriptionPlan);

    const userTpl = await ctx.services.translationTemplateRepository.getByUserId(userId);
    const outputConfig = resolveOutputConfig(userTpl, "word");

    const decision = await withTimeout(
      translate(
        {
          word: entry.original,
          sourceLang: sourceLangObj.code,
          targetLangs,
          nativeLang: settings.nativeLang,
          model: modelId,
          userId,
          inputType: entry.inputType,
          outputConfig,
        },
        ctx.services.ai.generateObject,
      ),
      LONG_OP_TIMEOUT_MS,
    );

    // The paid AI call has been made — bill it against the shared ledger (T16).
    await recordAiUsage(ctx, "dictionaryTranslate", creditCost, sourceLangObj.code, targetLangs);

    if (decision.status === "needs_clarification") {
      logEvent("dictionary.translate_needs_clarification", { entryId, status: decision.status }, "warn");
      return;
    }

    const { output } = decision;
    const translationRows = Object.entries(output.translations)
      .map(([code, lt]) => {
        const found = ctx.services.languageCache.getAllLangs().find((l) => l.code === code);
        if (!found) return null;
        return {
          targetLangId: found.id,
          text: lt.text,
          expressionType: lt.expressionType ?? undefined,
          equivalentNote: lt.equivalentNote ?? undefined,
          usageNote: lt.usageNote ?? undefined,
          connotationWarning: lt.connotationWarning ?? undefined,
          details: {
            synonyms: lt.synonyms ?? [],
            examples: lt.examples ?? [],
            alternatives: lt.alternatives ?? undefined,
          },
        };
      })
      .filter((r) => r !== null);

    if (translationRows.length > 0) {
      await ctx.services.vocabularyRepository.updateAllTranslations(entryId, translationRows);
    }

    // Update entry-level fields (emoji, nativeMeaning, sourceUsage with examples)
    await ctx.services.vocabularyRepository.updateEntry(entryId, {
      emoji: output.emoji || entry.emoji,
      nativeMeaning: output.nativeMeaning || entry.nativeMeaning,
      sourceUsage: output.sourceUsage ?? entry.sourceUsage,
    });

    // Render using the SAME renderer as normal translate mode — identical output
    const templateFields = resolveTemplate(userTpl).fields;
    const translationText = renderTranslation(
      output,
      languageOrderFromSettings(settings),
      lang,
      templateFields,
      settings.nativeLang,
    );

    // Update the message with the translation result + dictionary buttons
    const updatedEntry = await ctx.services.vocabularyRepository.findById(entryId);
    const hasTranslations = (updatedEntry?.translations.length ?? 0) > 0;
    const kb = buildDictionaryEntryKeyboard(entryId, page, lang, dictionaryId, { hasTranslations });
    await editMessageTextOrReply(ctx, translationText, { parse_mode: "HTML", reply_markup: kb });
  } catch (err) {
    logEvent("dictionary.translate_failed", { entryId, ...errorFields(err) }, "error");
    // Restore the card on error
    const text = renderDictionaryEntry(entry, makeLangCodeResolver(ctx), lang, order);
    const kb = buildDictionaryEntryKeyboard(entryId, page, lang, dictionaryId, { hasTranslations: false });
    const failureNote = isUserFacingTimeout(err) ? t("loadingTimeout", lang) : `❌ ${t("videoProcessingFailed", lang)}`;
    await editMessageTextOrReply(ctx, `${text}\n\n${failureNote}`, {
      parse_mode: "HTML",
      reply_markup: kb,
    });
  }
}
