import { isApiError } from "../lib/api-error";
import { cardOnScreen, cardPieces, showsTranslation } from "../lib/card-reveal";
import { withoutHiddenFields } from "../lib/card-template";
import { lockedFeature } from "../lib/locked-feature";
import type { Clarification, ClarificationOption, TranslateAnswer, TranslateResult } from "../lib/types";
import type { Api } from "./api";
import { type CardDetails, createCardDetails } from "./card-details";
import { type CardSave, createCardSave, wordKey } from "./card-save";
import { type CardTemplate, createCardTemplate } from "./card-template";
import type { Language } from "./language";
import { createLoaderText, type LoaderText } from "./loader-text";
import type { Offers } from "./offers";
import type { DeviceStorage, Haptics } from "./ports";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";
import { createTranslateHistory, type TranslateHistory } from "./translate-history";
import type { ExploreSubject } from "./word-explore";

export const MAX_TEXT = 500;
// Past the server's own model timeout: a stalled connection otherwise left the loader spinning for good.
const TIMEOUT_MS = 90_000;

/** What stands by the box after a word: a question back, a limit, or what went wrong. */
export type TranslateNotice =
  | { kind: "limit"; reason: "plan" | "daily_ceiling"; resetAt?: string }
  | { kind: "clarification"; text: string; view: Clarification }
  | { kind: "language"; text: string; ambiguous: boolean; languages: string[] }
  | { kind: "otherLanguage"; text: string; lang: string; supported: boolean; languages: string[] }
  /** A card from history too old to save. */
  | { kind: "stale" }
  | { kind: "error"; key: string; params?: Record<string, string | number> };

const REJECTED: Record<string, string> = {
  empty: "web.translate.rejected.empty",
  needs_text: "web.translate.rejected.needsText",
  emoji: "web.translate.rejected.emoji",
  command: "web.translate.rejected.command",
  digits: "web.translate.rejected.digits",
  tooLong: "web.translate.rejected.tooLong",
};

const ERRORS: Record<string, string> = {
  no_languages: "web.translate.noLanguages",
  needs_clarification: "web.translate.clarify",
  timeout: "web.translate.timeout",
  no_more_meanings: "web.explore.noMoreMeanings",
};

const FAILED: TranslateNotice = { kind: "error", key: "web.common.error" };

/** Why `text` has no translation. */
function noticeOf(error: unknown, text: string): TranslateNotice {
  if (!isApiError(error)) return FAILED;
  const { code = "", body, status } = error;
  const { languages = [] } = body;
  if (code === "limit" && status === 429)
    return { kind: "limit", reason: body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: body.resetAt };
  if (code === "needs_language" && languages.length > 0)
    return { kind: "language", text: body.text ?? text, ambiguous: body.kind !== "unrecognized", languages };
  if (code === "add_language" && body.lang)
    return {
      kind: "otherLanguage",
      text: body.text ?? text,
      lang: body.lang,
      supported: body.supported === true,
      languages,
    };
  if (code === "max_languages")
    return { kind: "error", key: "web.translate.maxLanguages", params: { max: body.limit ?? 0 } };
  if (code === "rejected")
    return {
      kind: "error",
      key: REJECTED[body.reason ?? ""] ?? "web.common.error",
      params: { max: body.maxLength ?? MAX_TEXT },
    };
  if (code === "needs_clarification" && body.message) {
    const { message, sourceLang = "", options = [] } = body;
    return { kind: "clarification", text, view: { message, sourceLang, options, languages } };
  }
  return ERRORS[code] ? { kind: "error", key: ERRORS[code] } : FAILED;
}

/** The languages a word can be tried in, when the question names some of its own or the learner's are to choose from. */
export function languageChoices({ options, languages }: Clarification): string[] {
  const offered = options.flatMap(({ kind, langCode }) => (kind === "source_language" && langCode ? [langCode] : []));
  return offered.length > 0 ? offered : languages;
}
export const answerOptions = ({ options }: Clarification): ClarificationOption[] =>
  options.filter(({ kind, langCode }) => !(kind === "source_language" && langCode));

export interface TranslateState {
  /** The box; one for every mode of the page. */
  text: string;
  busy: boolean;
  /** What was sent last. */
  asked: string;
  result: TranslateResult | null;
  /** The card as it settles during a request. */
  preview: TranslateResult | null;
  /** Bumped per shown card so each one opens folded, even when the same word is shown again. */
  seq: number;
  notice: TranslateNotice | null;
}

export interface TranslateScreen extends Store<TranslateState> {
  saving: CardSave;
  details: CardDetails;
  template: CardTemplate;
  history: TranslateHistory;
  loader: LoaderText;
  start: () => void;
  stop: () => void;
  setText: (text: string) => void;
  /** What the page shows: no part the learner turned off. */
  card: () => TranslateResult | null;
  /** The previous word, held dimmed until the new card has something to show. */
  stale: () => boolean;
  /** For `createWordExplore`; null while the card is being made, as it is not checked yet. */
  subject: () => ExploreSubject | null;
  submit: () => Promise<void>;
  answer: (text: string, choice: TranslateAnswer) => Promise<void>;
  cancel: () => void;
  /** Mirrors the bot's clarify buttons: each answer re-runs the translation with what the learner chose. */
  choose: (option: ClarificationOption) => void;
  /** A synonym is a word of its own: its card, in the language it was shown in. */
  search: (word: string, lang: string) => void;
  /** A meaning picked on the card: the same word again, made for that sense, in the language the card was in. */
  pickSense: (sense: string) => void;
  again: () => void;
  open: (card: TranslateResult) => void;
  /** The same word made anew from its card. */
  replace: (card: TranslateResult) => void;
}

interface Request {
  controller: AbortController;
  ended: "cancelled" | "replaced" | "timeout" | null;
}

export function createTranslate(
  ports: {
    api: Pick<
      Api,
      | "cardDetails"
      | "dictionaries"
      | "loaderPhrases"
      | "placeEntry"
      | "removeEntry"
      | "resetTemplate"
      | "restoreEntry"
      | "saveTemplate"
      | "saveTranslation"
      | "template"
      | "translateProgressive"
    >;
    haptics: Haptics;
    language: Pick<Language, "t">;
    offers: Pick<Offers, "show">;
    settings: Pick<SettingsScreen, "isOwnLanguage">;
    storage: DeviceStorage;
    toasts: Pick<Toasts, "done" | "failure">;
  },
  options: {
    /** Typed before the page was ready. */
    text?: string;
    /** A word is on its way: the card's place comes into view. */
    onSent?: () => void;
    onSettled?: () => void;
  } = {},
): TranslateScreen {
  const { api, haptics, offers, settings } = ports;
  const { get, set, subscribe } = createStore<TranslateState>({
    text: options.text ?? "",
    busy: false,
    asked: "",
    result: null,
    preview: null,
    seq: 0,
    notice: null,
  });
  let inFlight: Request | null = null;

  const onScreen = () => {
    const { busy, result, preview } = get();
    return busy ? cardOnScreen(result, preview) : { card: result, stale: false };
  };
  const stale = () => onScreen().stale;
  const newCard = () => set({ seq: get().seq + 1 });

  const template = createCardTemplate(ports);
  const history = createTranslateHistory(ports);
  // Each new wait phrase ("looking in the dictionary…") is a step of the search: a light tick says it is still going.
  // Once the translation shows, the streamed pieces tick instead.
  const loader = createLoaderText(ports, () => {
    const { busy, preview } = get();
    if (busy && !(preview && showsTranslation(preview))) haptics.play("tick");
  });

  function onExpired(): void {
    const { notice } = get();
    if (!notice || notice.kind === "error") set({ notice: { kind: "stale" } });
  }
  const current = () => get().result;
  const saving = createCardSave(ports, {
    current,
    onChanged(card, entryId, saved) {
      const shown = current();
      if (shown && wordKey(shown) === wordKey(card)) set({ result: { ...shown, savedEntryId: entryId } });
      history.update(card, (item) => ({ ...item, savedEntryId: saved ? entryId : null }));
    },
    onExpired,
  });
  const details = createCardDetails(ports, {
    current: () => (get().busy ? null : get().result),
    cardKey: () => get().seq,
    onLoaded(loaded) {
      set({ result: loaded });
      history.update(loaded, () => loaded);
    },
    onExpired,
  });

  function card(): TranslateResult | null {
    const shown = onScreen().card;
    // `result` stays whole, so a part turned off and on again comes back without a new translation.
    const { fields } = template.get();
    return shown && fields ? withoutHiddenFields(shown, fields) : shown;
  }

  // `sameCard`: the final version of the card the preview already showed. Keeping its keys lets the blocks
  // carry on typing where they are; a new key remounted every block and flashed the whole card.
  function show(result: TranslateResult, sameCard = false): void {
    set({ result });
    saving.reset(result);
    if (!sameCard) newCard();
  }

  /** A card translated once, from a language the learner did not save, re-runs once too. */
  const from = (sourceLang: string): TranslateAnswer => ({
    sourceLang,
    ...(settings.isOwnLanguage(sourceLang) ? {} : { once: true }),
  });

  async function answer(text: string, choice: TranslateAnswer): Promise<void> {
    if (get().busy || text === "") return;
    set({ busy: true, asked: text });
    options.onSent?.();
    const request: Request = { controller: new AbortController(), ended: null };
    inFlight = request;
    const timer = setTimeout(() => end("timeout"), TIMEOUT_MS);
    set({ preview: null, notice: null });
    haptics.play("tap");
    void loader.start();
    // A new word starts with fresh blocks, so no state (an open "more", a copied tick) carries over: now, or when it
    // takes the place of the word held on screen.
    if (!stale()) newCard();
    // A preview can repeat the card unchanged; only a piece that is new on screen ticks.
    let pieces = 0;
    function onPreview(preview: TranslateResult): void {
      const held = stale();
      set({ preview });
      if (held && !stale()) newCard();
      const landed = cardPieces(preview);
      if (landed > pieces) haptics.play("tick");
      pieces = landed;
    }
    try {
      const fresh = await api.translateProgressive(text, choice, onPreview, request.controller.signal);
      // A history pick made while this was in flight already owns the screen.
      if (request.ended) return;
      show(fresh, !stale());
      template.cardShown(true);
      haptics.play("success");
      history.remember(fresh);
      // Only on success: a failed or clarifying answer keeps the text so the learner can retry or edit it.
      set({ text: "" });
    } catch (error) {
      if (request.ended === "timeout") set({ notice: { kind: "error", key: "web.translate.timeout" } });
      if (!request.ended) refuse(error, text);
      // A question back (which language, which meaning) is a turn of the talk, not a failure: only a dead end buzzes.
      const { notice } = get();
      if (request.ended !== "replaced" && (notice?.kind === "error" || notice?.kind === "limit")) haptics.play("error");
    } finally {
      clearTimeout(timer);
      if (inFlight === request) inFlight = null;
      loader.stop();
      set({ busy: false, preview: null });
      options.onSettled?.();
    }
  }

  function refuse(error: unknown, text: string): void {
    const locked = lockedFeature(error);
    if (locked) {
      offers.show(locked);
      return;
    }
    const notice = noticeOf(error, text);
    // The card on screen stays while a word fails for a passing reason; only a question about the word replaces it.
    set(notice.kind === "error" ? { notice } : { notice, result: null });
  }

  function end(why: NonNullable<Request["ended"]>): void {
    if (!inFlight) return;
    inFlight.ended ??= why;
    inFlight.controller.abort();
  }

  return {
    get,
    subscribe,
    saving,
    details,
    template,
    history,
    loader,
    start() {
      history.load();
      void saving.loadDictionaries();
    },
    stop: loader.stop,
    setText: (text) => set({ text }),
    card,
    stale,
    subject() {
      const shown = card();
      return shown && !get().busy ? { kind: "card", card: shown, key: `shown:${get().seq}` } : null;
    },
    submit: () => answer(get().text.trim(), {}),
    answer,
    cancel: () => end("cancelled"),
    choose(option) {
      const { notice } = get();
      if (notice?.kind !== "clarification") return;
      const sourceLang = option.langCode ?? notice.view.sourceLang;
      if (option.kind === "typo_correction" && option.correctedText) {
        set({ text: option.correctedText });
        void answer(option.correctedText, { sourceLang, asWritten: true });
      } else if (option.kind === "translate_as_written") {
        void answer(notice.text, { sourceLang, asWritten: true });
      } else {
        void answer(notice.text, { sourceLang, context: `${option.label ?? option.value}: ${option.value}` });
      }
    },
    search(word, lang) {
      // The box shows the word, so a failed search can be retried or edited, as one typed in.
      set({ text: word });
      void answer(word, from(lang));
    },
    pickSense(sense) {
      const shown = current();
      if (shown) void answer(shown.original, { ...from(shown.sourceLang), sense });
    },
    again() {
      const shown = current();
      if (!shown) return;
      const context = shown.context ? { context: shown.context } : {};
      void answer(shown.original, { ...from(shown.sourceLang), ...context });
    },
    open(entry) {
      end("replaced");
      set({ notice: null });
      show(entry);
      template.cardShown(false);
    },
    // A clarified card that arrives after the learner moved on to another word must not replace it.
    replace(fresh) {
      const shown = current();
      if (get().busy || !shown || wordKey(shown) !== wordKey(fresh)) return;
      show(fresh);
      history.remember(fresh);
    },
  };
}
