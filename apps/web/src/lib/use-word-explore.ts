import { FEATURE_GATES, type FeatureGate, type FeatureState } from "@polyglot/core/paid-features";
import { Crosshair, History, MessageCircleQuestion, Send } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import type { BarAction } from "./action-bar";
import { ApiError, api } from "./api";
import { t } from "./i18n";
import { currentState, featureAccess, lockedFeature, type PaidFeatureEmits, showPlansFor } from "./paid-features";
import { isOwnLanguage } from "./settings-store";
import { shareWord } from "./share-word";
import type { CardFeatures, MentorTurn, ShareableWord, TranslateResult } from "./types";

export const MAX_EXPLORE_QUESTION = 1000;
// The bot's mentor window; the server trims to it too, this keeps the request small.
const MAX_THREAD = 20;

type InputType = "word" | "phrase" | "sentence";

/** A saved word: the server keeps its etymology and reads the whole card itself. */
export interface ExploreEntry {
  id: number;
  original: string;
  sourceLang: string;
  inputType?: InputType;
  etymology: string | null;
  etymologyEligible: boolean;
}

/**
 * A card not saved (or not saved yet): it rides along with every question, as the web keeps no card state. `key`
 * names a card that is rebuilt while it stays the same word (a picked word once saved); without one, every new card
 * object is a new card (a clarified translation).
 */
export type ExploreSubject =
  | { kind: "card"; card: TranslateResult; key?: string }
  | { kind: "entry"; entry: ExploreEntry };

export interface ExploreNotice {
  limit: { reason?: "plan" | "daily_ceiling"; resetAt?: string } | null;
  errorKey: string | null;
  errorParams: Record<string, string | number>;
}

export const NO_NOTICE: ExploreNotice = { limit: null, errorKey: null, errorParams: {} };

/** How a failed etymology, mentor or clarify request reads to the learner, the same on every card. */
export function exploreNotice(error: unknown): ExploreNotice {
  if (!(error instanceof ApiError)) return { ...NO_NOTICE, errorKey: "web.common.error" };
  if (error.code === "limit")
    return {
      ...NO_NOTICE,
      limit: { reason: error.body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: error.body.resetAt },
    };
  if (error.code === "mentor_limit")
    return { ...NO_NOTICE, errorKey: "web.explore.mentorLimit", errorParams: { limit: error.body.limit ?? 0 } };
  if (error.status === 504) return { ...NO_NOTICE, errorKey: "web.translate.timeout" };
  return { ...NO_NOTICE, errorKey: "web.common.error" };
}

/** Null for a card the server cannot vouch for: only its own text goes to a friend. */
function shareable(subject: ExploreSubject): ShareableWord | null {
  if (subject.kind === "entry") return { entryId: subject.entry.id };
  const { saveToken, savedEntryId } = subject.card;
  if (saveToken) return { saveToken };
  return savedEntryId ? { entryId: savedEntryId } : null;
}

/** The client's copy of the server's rule, for cards the server did not judge (an expression, a picked word). */
export function etymologyEligible(
  inputType: InputType,
  sourceLang: string,
  nativeLang: string | null | undefined,
): boolean {
  return inputType !== "sentence" && sourceLang !== nativeLang;
}

export type RevealTarget = "clarify" | "mentor" | "etymology";

export interface ExploreOptions {
  /** Clarify re-translates the card; only a translate card can take the fresh one in its place. */
  onReplace?: (result: TranslateResult) => void;
  /** A paid action the plan lacks was asked for: its id. */
  onLocked?: (...args: PaidFeatureEmits["locked"]) => void;
}

function subjectKey(subject: ExploreSubject | null): unknown {
  if (!subject) return null;
  if (subject.kind === "entry") return `entry:${subject.entry.id}`;
  return subject.key ?? subject.card;
}

/**
 * Everything a word card offers beyond the word itself — etymology, the mentor, clarify — for every place a card
 * shows, saved or not, so no card lacks an action another one has.
 */
export function useWordExplore(source: () => ExploreSubject | null, options: ExploreOptions = {}) {
  const subject = computed(source);
  const onLocked = options.onLocked ?? showPlansFor;
  const panel = ref<"clarify" | "mentor" | null>(null);
  const busy = ref<"clarify" | "etymology" | "mentor" | null>(null);
  const etymology = ref<string | null>(null);
  const etymologyOpen = ref(false);
  const thread = ref<MentorTurn[]>([]);
  const question = ref("");
  const clarifyText = ref("");
  const notice = ref<ExploreNotice>(NO_NOTICE);
  // Etymology sits higher on the card than the panel, so each says its own notice where the learner tapped.
  const noticeAt = ref<"etymology" | "panel">("panel");

  function reset(): void {
    const current = subject.value;
    panel.value = null;
    etymology.value = current?.kind === "entry" ? current.entry.etymology : null;
    etymologyOpen.value = false;
    thread.value = [];
    question.value = "";
    clarifyText.value = "";
    notice.value = NO_NOTICE;
  }
  watch(() => subjectKey(subject.value), reset, { immediate: true });

  const inputType = computed<InputType>(() => {
    const current = subject.value;
    if (!current) return "word";
    if (current.kind === "entry") return current.entry.inputType ?? "word";
    return current.card.sentence ? "sentence" : (current.card.inputType ?? "word");
  });
  const eligible = computed(() => {
    const current = subject.value;
    if (!current) return false;
    return current.kind === "entry" ? current.entry.etymologyEligible : current.card.etymologyEligible === true;
  });
  const headword = computed(() => {
    const current = subject.value;
    if (!current) return "";
    return current.kind === "entry"
      ? current.entry.original
      : (current.card.sourceUsage?.headword ?? current.card.original);
  });
  const menuLabel = computed(() => t(`web.explore.${inputType.value}`));
  const retranslating = computed(() => busy.value === "clarify");

  // A fresh translation says what it opens itself, newer than what the page knew when it loaded.
  function accessTo(feature: keyof CardFeatures): FeatureState {
    const current = subject.value;
    const own = current?.kind === "card" ? current.card.features?.[feature] : undefined;
    return own === undefined ? featureAccess(feature) : currentState(feature, own ? "ok" : "locked");
  }

  const gateOf = (feature: keyof CardFeatures): FeatureGate => FEATURE_GATES[accessTo(feature)];

  /** True when the plan lacks it: the place has been told, and the action must stop. */
  function stopLocked(feature: keyof CardFeatures): boolean {
    if (!gateOf(feature).opensPlans) return false;
    onLocked(feature);
    return true;
  }

  function fail(error: unknown): void {
    const feature = lockedFeature(error);
    if (feature) onLocked(feature);
    else notice.value = exploreNotice(error);
  }

  function open(next: "clarify" | "mentor"): boolean {
    noticeAt.value = "panel";
    notice.value = NO_NOTICE;
    if (stopLocked(next === "clarify" ? "clarification" : "mentor")) return false;
    panel.value = next;
    return true;
  }

  /** Opens the word's history, fetching it the first time; a saved one is shown as it is. */
  async function loadEtymology(): Promise<boolean> {
    const current = subject.value;
    if (!etymology.value && stopLocked("etymology")) return false;
    etymologyOpen.value = true;
    if (!current || etymology.value || busy.value === "etymology") return etymology.value !== null;
    noticeAt.value = "etymology";
    notice.value = NO_NOTICE;
    busy.value = "etymology";
    try {
      const answer =
        current.kind === "entry"
          ? await api.entryEtymology(current.entry.id)
          : await api.etymology({
              original: current.card.original,
              sourceLang: current.card.sourceLang,
              inputType: inputType.value === "phrase" ? "phrase" : "word",
            });
      // A card changed while the answer was on its way: it belongs to the old one.
      if (subjectKey(subject.value) === subjectKey(current)) etymology.value = answer.etymology;
      return true;
    } catch (error) {
      // Refused by the plan: nothing to say under the row, the plans are on screen.
      if (lockedFeature(error)) etymologyOpen.value = false;
      fail(error);
      return false;
    } finally {
      busy.value = null;
    }
  }

  /** null asks the mentor to explain the card; true when it answered. */
  async function ask(typed: string | null): Promise<boolean> {
    const current = subject.value;
    const text = typed?.trim() ?? "";
    if (!current || busy.value !== null || (typed !== null && text === "")) return false;
    if (stopLocked("mentor")) return false;
    busy.value = "mentor";
    noticeAt.value = "panel";
    notice.value = NO_NOTICE;
    const history = thread.value.slice(-MAX_THREAD);
    const asked = typed === null ? {} : { question: text };
    try {
      const reply =
        current.kind === "entry"
          ? await api.entryMentor(current.entry.id, { ...asked, history })
          : await api.mentor({
              card: current.card,
              ...(typed === null ? { explain: true } : asked),
              ...(etymology.value ? { etymology: etymology.value } : {}),
              history,
            });
      if (subjectKey(subject.value) !== subjectKey(current)) return false;
      thread.value = [
        ...history,
        { role: "user", content: reply.question },
        { role: "assistant", content: reply.answer },
      ];
      question.value = "";
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      busy.value = null;
    }
  }

  async function clarify(): Promise<void> {
    const current = subject.value;
    const context = clarifyText.value.trim();
    if (current?.kind !== "card" || !options.onReplace || context === "" || busy.value !== null) return;
    busy.value = "clarify";
    noticeAt.value = "panel";
    notice.value = NO_NOTICE;
    try {
      // A card translated once, from a language the learner did not save, re-runs once too.
      const once = isOwnLanguage(current.card.sourceLang) ? {} : { once: true };
      const fresh = await api.translate(current.card.original, {
        sourceLang: current.card.sourceLang,
        ...once,
        context,
        clarify: true,
      });
      options.onReplace(fresh);
    } catch (error) {
      fail(error);
    } finally {
      busy.value = null;
    }
  }

  // Picked from a menu, what an action opens lands below everything else on the card: the panel brings it into view.
  const revealed = ref<{ what: RevealTarget; seq: number } | null>(null);
  function reveal(what: RevealTarget): void {
    revealed.value = { what, seq: (revealed.value?.seq ?? 0) + 1 };
  }

  const actions = computed<BarAction[]>(() => {
    if (!subject.value) return [];
    const list: BarAction[] = [];
    const show = (what: "clarify" | "mentor") => () => {
      if (open(what)) reveal(what);
    };
    if (subject.value.kind === "card" && options.onReplace)
      list.push({
        key: "clarify",
        label: t("web.explore.clarify"),
        icon: Crosshair,
        hue: "blue",
        locked: gateOf("clarification").gem,
        onSelect: show("clarify"),
      });
    list.push({
      key: "mentor",
      label: t("web.explore.mentor"),
      icon: MessageCircleQuestion,
      hue: "violet",
      locked: gateOf("mentor").gem,
      onSelect: show("mentor"),
    });
    if (eligible.value)
      list.push({
        key: "etymology",
        label: t("web.explore.etymology"),
        icon: History,
        hue: "yellow",
        locked: !etymology.value && gateOf("etymology").gem,
        onSelect: () => {
          const loaded = loadEtymology();
          if (!etymologyOpen.value) return;
          reveal("etymology");
          void loaded.then(() => reveal("etymology"));
        },
      });
    const word = shareable(subject.value);
    if (word)
      list.push({
        key: "share",
        label: t("web.friends.share"),
        icon: Send,
        hue: "green",
        onSelect: () => shareWord(headword.value, word),
      });
    return list;
  });

  return {
    gateOf,
    subject,
    panel,
    busy,
    etymology,
    etymologyOpen,
    eligible,
    thread,
    question,
    clarifyText,
    notice,
    noticeAt,
    headword,
    menuLabel,
    retranslating,
    actions,
    revealed,
    loadEtymology,
    ask,
    clarify,
    open,
    close: () => {
      panel.value = null;
    },
  };
}

export type WordExplore = ReturnType<typeof useWordExplore>;
