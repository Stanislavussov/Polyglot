export type CallbackRestartSafetyClass = "stateless-restorable" | "session-backed" | "intentionally-ephemeral";

export interface CallbackContract {
  family:
    | "translation"
    | "flashcard"
    | "dictionary"
    | "template"
    | "settings"
    | "notification"
    | "subscription"
    | "sign-in";
  prefix: string;
  restartSafety: CallbackRestartSafetyClass;
  durableLookupKey: string;
  dbSource: string;
  expiryBehavior: string;
  maxExampleData: string;
}

const MAX_TELEGRAM_CALLBACK_DATA_BYTES = 64;

export const callbackContracts = [
  {
    family: "translation",
    prefix: "tr:save",
    restartSafety: "session-backed",
    durableLookupKey: "currently Telegram message_id; target is translationRequestId",
    dbSource: "translation_requests plus pending translation snapshot storage from Task 61 follow-up",
    expiryBehavior: "localized stale translation callback and stale callback metric",
    maxExampleData: "tr:save:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:remove",
    restartSafety: "session-backed",
    durableLookupKey: "currently Telegram message_id; the entry id is the card's savedWordId in the session",
    dbSource: "vocabulary_entries soft delete scoped by owner",
    expiryBehavior: "localized stale translation callback and stale callback metric",
    maxExampleData: "tr:remove:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:skip",
    restartSafety: "session-backed",
    durableLookupKey: "currently Telegram message_id; target is translationRequestId",
    dbSource: "translation_requests plus pending translation snapshot storage from Task 61 follow-up",
    expiryBehavior: "localized stale translation callback and stale callback metric",
    maxExampleData: "tr:skip:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:regen",
    restartSafety: "session-backed",
    durableLookupKey: "target language code plus currently Telegram message_id",
    dbSource: "translation_requests plus vocabulary rows when savedWordId exists",
    expiryBehavior: "localized stale translation callback and stale callback metric",
    maxExampleData: "tr:regen:zh-Hant:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:clarifypost",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id",
    dbSource: "session translationMap",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:clarifypost:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:altmeaning",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id",
    dbSource: "session translationMap",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:altmeaning:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:more",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id",
    dbSource: "session translationMap",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:more:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:less",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id",
    dbSource: "session translationMap",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:less:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:mentor",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id",
    dbSource: "session translationMap for the card; mentor_messages for the answer thread",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:mentor:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:say",
    restartSafety: "session-backed",
    durableLookupKey: "target language code plus Telegram message_id",
    dbSource: "session translationMap for the text; tts_cache for the audio file_id",
    expiryBehavior: "localized stale translation callback and stale callback metric",
    maxExampleData: "tr:say:zh-Hant:2147483647",
  },
  {
    family: "translation",
    prefix: "tr:mistype",
    restartSafety: "intentionally-ephemeral",
    durableLookupKey: "none",
    dbSource: "none",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:mistype:confirm",
  },
  {
    family: "translation",
    prefix: "tr:langselect",
    restartSafety: "intentionally-ephemeral",
    durableLookupKey: "none",
    dbSource: "none",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:langselect:cs",
  },
  {
    family: "translation",
    prefix: "tr:clarify",
    restartSafety: "intentionally-ephemeral",
    durableLookupKey: "none",
    dbSource: "none",
    expiryBehavior: "localized stale translation callback",
    maxExampleData: "tr:clarify:option:12",
  },
  {
    family: "translation",
    prefix: "tr:oos",
    restartSafety: "session-backed",
    durableLookupKey: "Telegram message_id keyed into session pendingOutOfSet",
    dbSource: "session pendingOutOfSet map; language added via user_language_settings on add",
    expiryBehavior: "localized staleSession when the prompt entry is gone or the button language drifts",
    maxExampleData: "tr:oos:once:zh-Hant",
  },
  {
    family: "flashcard",
    prefix: "fc",
    restartSafety: "session-backed",
    durableLookupKey:
      "vocabulary_translation id (fc:rate) or entry id (fc:del), checked against the session's current card",
    dbSource: "vocabulary_translations SRS columns, vocabulary_entries difficulty and soft delete, word_review_log",
    expiryBehavior:
      "localized flashcardSessionExpired, also when fc:rate/fc:del names a card the deck moved past and for legacy srs:*, fc:next|done|start|fb:*",
    maxExampleData: "fc:rate:again:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:page",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id and page number",
    dbSource: "vocabulary_dictionaries plus vocabulary_entries scoped by user id",
    expiryBehavior: "re-render page from DB; no session required",
    maxExampleData: "dict:page:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:view",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id, entry id, and optional page number",
    dbSource: "vocabulary_dictionaries, vocabulary_entries, and vocabulary_translations scoped by owner",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:view:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:delete",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id, entry id, and current page when present",
    dbSource: "vocabulary_dictionary_entries scoped by owner",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:delete:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:confirm-delete",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id, entry id, and page number",
    dbSource:
      "vocabulary_dictionary_entries scoped by owner; soft delete of the entry when this is its last membership",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:confirm-delete:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:restore",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id, entry id, and page number",
    dbSource: "vocabulary_entries restore and vocabulary_dictionary_entries re-link, both scoped by owner",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:restore:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:list",
    restartSafety: "stateless-restorable",
    durableLookupKey: "user id",
    dbSource: "vocabulary_dictionaries scoped by user id",
    expiryBehavior: "re-render dictionary switcher from DB",
    maxExampleData: "dict:list",
  },
  {
    family: "dictionary",
    prefix: "dict:open",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id",
    dbSource: "vocabulary_dictionaries scoped by user id",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:open:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:add",
    restartSafety: "stateless-restorable",
    durableLookupKey: "source dictionary id, entry id, target dictionary id, page",
    dbSource: "vocabulary_dictionary_entries scoped by owner",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:add:2147483647:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:move",
    restartSafety: "stateless-restorable",
    durableLookupKey: "source dictionary id, entry id, target dictionary id, page",
    dbSource: "vocabulary_dictionary_entries scoped by owner",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:move:2147483647:2147483647:2147483647:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:search",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id",
    dbSource: "vocabulary_dictionaries scoped by user id; the prompt is armed in the Postgres-backed session",
    expiryBehavior: "localized noResults if missing or not owned",
    maxExampleData: "dict:search:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:search-clear",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id",
    dbSource: "vocabulary_dictionaries plus vocabulary_entries scoped by user id",
    expiryBehavior: "re-render the unfiltered first page from DB",
    maxExampleData: "dict:search-clear:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:sort",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id and the sort order itself",
    dbSource: "vocabulary_dictionaries plus vocabulary_entries scoped by user id",
    expiryBehavior: "re-render the first page from DB in the requested order",
    maxExampleData: "dict:sort:2147483647:recent",
  },
  {
    family: "dictionary",
    prefix: "dict:pack",
    restartSafety: "stateless-restorable",
    durableLookupKey: "dictionary id",
    dbSource: "vocabulary_dictionaries scoped by user id; publishes into word_packs",
    expiryBehavior: "admin-only; republishing refreshes the same pack",
    maxExampleData: "dict:pack:2147483647",
  },
  {
    family: "dictionary",
    prefix: "dict:close",
    restartSafety: "stateless-restorable",
    durableLookupKey: "none",
    dbSource: "none",
    expiryBehavior: "delete message; ignore already-deleted messages",
    maxExampleData: "dict:close",
  },
  {
    family: "template",
    prefix: "tpl",
    restartSafety: "intentionally-ephemeral",
    durableLookupKey: "none",
    dbSource: "translation_templates only on save",
    expiryBehavior: "localized templateSessionExpired",
    maxExampleData: "tpl:toggle:connotationWarning",
  },
  {
    family: "settings",
    prefix: "set",
    restartSafety: "stateless-restorable",
    durableLookupKey: "selected setting value",
    dbSource: "user_language_settings and notification settings",
    expiryBehavior: "localized settingsSessionExpired when awaiting text context is gone",
    maxExampleData: "set:notif:time:23:59",
  },
  {
    family: "subscription",
    prefix: "plan:upgrade",
    restartSafety: "stateless-restorable",
    durableLookupKey: "none — the screen is rebuilt from the plan catalog",
    dbSource: "rate_limit_plans and plan_feature_access",
    expiryBehavior: "re-renders the current plan comparison; never expires",
    maxExampleData: "plan:upgrade",
  },
  {
    family: "subscription",
    prefix: "plan:buy",
    restartSafety: "stateless-restorable",
    durableLookupKey: "plan name",
    dbSource: "rate_limit_plans (a plan that is inactive or unpriced is refused)",
    expiryBehavior: "localized checkoutFailed when the plan is no longer for sale",
    maxExampleData: "plan:buy:unlimited",
  },
  {
    family: "subscription",
    prefix: "plan:confirm",
    restartSafety: "stateless-restorable",
    durableLookupKey: "plan name",
    dbSource: "rate_limit_plans, then subscriptions on activation",
    expiryBehavior: "localized checkoutFailed when the plan is no longer for sale",
    maxExampleData: "plan:confirm:unlimited",
  },
  {
    family: "subscription",
    prefix: "plan:cancel",
    restartSafety: "intentionally-ephemeral",
    durableLookupKey: "none",
    dbSource: "none — nothing was written before confirmation",
    expiryBehavior: "acknowledges and says nothing was charged",
    maxExampleData: "plan:cancel",
  },
  {
    family: "notification",
    prefix: "notif",
    restartSafety: "stateless-restorable",
    durableLookupKey: "vocabulary entry id",
    dbSource: "vocabulary entries + notification history",
    expiryBehavior: "answer callback and remove stale keyboard when possible",
    maxExampleData: "notif:fb:normal:123",
  },
  {
    family: "sign-in",
    prefix: "weblogin",
    restartSafety: "stateless-restorable",
    durableLookupKey: "the sign-in challenge the page made",
    dbSource: "web_login_approvals",
    expiryBehavior: "confirms again; a page that stopped waiting collects nothing and the approval expires",
    maxExampleData: "weblogin:app:47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU",
  },
] as const satisfies readonly CallbackContract[];

export function getCallbackDataByteLength(data: string): number {
  return Buffer.byteLength(data, "utf8");
}

export function isValidTelegramCallbackData(data: string): boolean {
  return getCallbackDataByteLength(data) <= MAX_TELEGRAM_CALLBACK_DATA_BYTES;
}

export { MAX_TELEGRAM_CALLBACK_DATA_BYTES };
