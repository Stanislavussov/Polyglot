import { FEATURE_GATES, type FeatureGate, type FeatureState, type PaidFeatureId } from "@polyglot/core/paid-features";
import { type ExploreNotice, exploreNotice, type InputType, NO_NOTICE } from "../lib/explore-notice";
import type { Hue } from "../lib/hues";
import { lockedFeature } from "../lib/locked-feature";
import type { CardFeatures, MentorTurn, ShareableWord, TranslateResult } from "../lib/types";
import type { Access } from "./access";
import type { Api } from "./api";
import type { Offers } from "./offers";
import type { SettingsScreen } from "./settings";
import type { Sharing } from "./sharing";
import { createStore, type Store } from "./store";

export const MAX_EXPLORE_QUESTION = 1000;
// The bot's mentor window; the server trims to it too, this keeps the request small.
const MAX_THREAD = 20;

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

/** Null for a card the server cannot vouch for: only its own text goes to a friend. */
function shareable(subject: ExploreSubject): ShareableWord | null {
  if (subject.kind === "entry") return { entryId: subject.entry.id };
  const { saveToken, savedEntryId } = subject.card;
  if (saveToken) return { saveToken };
  return savedEntryId ? { entryId: savedEntryId } : null;
}

/** What names the card: the same key is the same word, however often it is rebuilt. */
export function subjectKey(subject: ExploreSubject | null): unknown {
  if (!subject) return null;
  if (subject.kind === "entry") return `entry:${subject.entry.id}`;
  return subject.key ?? subject.card;
}

export type RevealTarget = "clarify" | "mentor" | "etymology";

export interface ExploreOptions {
  /** The card on screen now. */
  subject: () => ExploreSubject | null;
  /** Clarify re-translates the card; only a translate card can take the fresh one in its place. */
  onReplace?: (result: TranslateResult) => void;
  /** A paid action the plan lacks was asked for. */
  onLocked?: (feature: PaidFeatureId) => void;
}

export interface ExploreAction {
  key: RevealTarget | "share";
  /** A text key. */
  label: string;
  hue: Hue;
  locked?: boolean;
  run: () => void;
}

export interface ExploreState {
  panel: "clarify" | "mentor" | null;
  busy: "clarify" | "etymology" | "mentor" | null;
  etymology: string | null;
  etymologyOpen: boolean;
  thread: MentorTurn[];
  question: string;
  clarifyText: string;
  notice: ExploreNotice;
  /** Etymology sits higher on the card than the panel, so each says its own notice where the learner tapped. */
  noticeAt: "etymology" | "panel";
  /** Picked from a menu, what an action opens lands below everything else on the card: it has to be brought into view. */
  revealed: { what: RevealTarget; seq: number } | null;
}

export interface WordExplorer extends Store<ExploreState> {
  /** Another card has come: nothing of the last one stays. */
  renew: () => void;
  eligible: () => boolean;
  headword: () => string;
  /** A text key. */
  menuLabel: () => string;
  gateOf: (feature: keyof CardFeatures) => FeatureGate;
  actions: () => ExploreAction[];
  open: (what: "clarify" | "mentor") => boolean;
  close: () => void;
  foldEtymology: () => void;
  setQuestion: (text: string) => void;
  setClarifyText: (text: string) => void;
  /** Opens the word's history, fetching it the first time; a saved one is shown as it is. */
  loadEtymology: () => Promise<boolean>;
  /** null asks the mentor to explain the card; true when it answered. */
  ask: (typed: string | null) => Promise<boolean>;
  clarify: () => Promise<void>;
}

const CLEAN = {
  panel: null,
  etymologyOpen: false,
  thread: [],
  question: "",
  clarifyText: "",
  notice: NO_NOTICE,
} satisfies Partial<ExploreState>;

/**
 * Everything a word card offers beyond the word itself — etymology, the mentor, clarify — for every place a card
 * shows, saved or not, so no card lacks an action another one has.
 */
export function createWordExplore(
  ports: {
    api: Pick<Api, "entryEtymology" | "etymology" | "entryMentor" | "mentor" | "translate">;
    access: Access;
    offers: Offers;
    settings: Pick<SettingsScreen, "isOwnLanguage">;
    sharing: Sharing;
  },
  { subject, onReplace, onLocked = ports.offers.show }: ExploreOptions,
): WordExplorer {
  const { api, access, settings, sharing } = ports;
  const savedEtymology = (): string | null => {
    const current = subject();
    return current?.kind === "entry" ? current.entry.etymology : null;
  };
  const { get, set, subscribe } = createStore<ExploreState>({
    ...CLEAN,
    busy: null,
    etymology: savedEtymology(),
    noticeAt: "panel",
    revealed: null,
  });

  function inputType(): InputType {
    const current = subject();
    if (!current) return "word";
    if (current.kind === "entry") return current.entry.inputType ?? "word";
    return current.card.sentence ? "sentence" : (current.card.inputType ?? "word");
  }

  function eligible(): boolean {
    const current = subject();
    if (!current) return false;
    return current.kind === "entry" ? current.entry.etymologyEligible : current.card.etymologyEligible === true;
  }

  function headword(): string {
    const current = subject();
    if (!current) return "";
    return current.kind === "entry"
      ? current.entry.original
      : (current.card.sourceUsage?.headword ?? current.card.original);
  }

  // A fresh translation says what it opens itself, newer than what the page knew when it loaded.
  function accessTo(feature: keyof CardFeatures): FeatureState {
    const current = subject();
    const own = current?.kind === "card" ? current.card.features?.[feature] : undefined;
    return own === undefined ? access.of(feature) : access.current(feature, own ? "ok" : "locked");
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
    else set({ notice: exploreNotice(error) });
  }

  function open(next: "clarify" | "mentor"): boolean {
    set({ noticeAt: "panel", notice: NO_NOTICE });
    if (stopLocked(next === "clarify" ? "clarification" : "mentor")) return false;
    set({ panel: next });
    return true;
  }

  async function loadEtymology(): Promise<boolean> {
    const current = subject();
    if (!get().etymology && stopLocked("etymology")) return false;
    set({ etymologyOpen: true });
    if (!current || get().etymology || get().busy === "etymology") return get().etymology !== null;
    set({ noticeAt: "etymology", notice: NO_NOTICE, busy: "etymology" });
    try {
      const { etymology } =
        current.kind === "entry"
          ? await api.entryEtymology(current.entry.id)
          : await api.etymology({
              original: current.card.original,
              sourceLang: current.card.sourceLang,
              inputType: inputType() === "phrase" ? "phrase" : "word",
            });
      // A card changed while the answer was on its way: it belongs to the old one.
      if (subjectKey(subject()) === subjectKey(current)) set({ etymology });
      return true;
    } catch (error) {
      // Refused by the plan: nothing to say under the row, the plans are on screen.
      if (lockedFeature(error)) set({ etymologyOpen: false });
      fail(error);
      return false;
    } finally {
      set({ busy: null });
    }
  }

  async function ask(typed: string | null): Promise<boolean> {
    const current = subject();
    const text = typed?.trim() ?? "";
    if (!current || get().busy !== null || (typed !== null && text === "")) return false;
    if (stopLocked("mentor")) return false;
    set({ busy: "mentor", noticeAt: "panel", notice: NO_NOTICE });
    const { etymology } = get();
    const history = get().thread.slice(-MAX_THREAD);
    const asked = typed === null ? {} : { question: text };
    try {
      const reply =
        current.kind === "entry"
          ? await api.entryMentor(current.entry.id, { ...asked, history })
          : await api.mentor({
              card: current.card,
              ...(typed === null ? { explain: true } : asked),
              ...(etymology ? { etymology } : {}),
              history,
            });
      if (subjectKey(subject()) !== subjectKey(current)) return false;
      const answered: MentorTurn[] = [
        { role: "user", content: reply.question },
        { role: "assistant", content: reply.answer },
      ];
      set({ thread: [...history, ...answered], question: "" });
      return true;
    } catch (error) {
      fail(error);
      return false;
    } finally {
      set({ busy: null });
    }
  }

  async function clarify(): Promise<void> {
    const current = subject();
    const context = get().clarifyText.trim();
    if (current?.kind !== "card" || !onReplace || context === "" || get().busy !== null) return;
    set({ busy: "clarify", noticeAt: "panel", notice: NO_NOTICE });
    try {
      // A card translated once, from a language the learner did not save, re-runs once too.
      const alone = settings.isOwnLanguage(current.card.sourceLang) ? {} : { once: true };
      const fresh = await api.translate(current.card.original, {
        sourceLang: current.card.sourceLang,
        ...alone,
        context,
        clarify: true,
        lazyDetails: true,
      });
      onReplace(fresh);
    } catch (error) {
      fail(error);
    } finally {
      set({ busy: null });
    }
  }

  const reveal = (what: RevealTarget): void => set({ revealed: { what, seq: (get().revealed?.seq ?? 0) + 1 } });

  function actions(): ExploreAction[] {
    const current = subject();
    if (!current) return [];
    const show = (what: "clarify" | "mentor") => () => {
      if (open(what)) reveal(what);
    };
    const list: ExploreAction[] = [];
    if (current.kind === "card" && onReplace)
      list.push({
        key: "clarify",
        label: "web.explore.clarify",
        hue: "blue",
        locked: gateOf("clarification").gem,
        run: show("clarify"),
      });
    list.push({
      key: "mentor",
      label: "web.explore.mentor",
      hue: "violet",
      locked: gateOf("mentor").gem,
      run: show("mentor"),
    });
    if (eligible())
      list.push({
        key: "etymology",
        label: "web.explore.etymology",
        hue: "yellow",
        locked: !get().etymology && gateOf("etymology").gem,
        run: () => {
          const loaded = loadEtymology();
          if (!get().etymologyOpen) return;
          reveal("etymology");
          void loaded.then(() => reveal("etymology"));
        },
      });
    const word = shareable(current);
    if (word)
      list.push({
        key: "share",
        label: "web.friends.share",
        hue: "green",
        run: () => sharing.share(headword(), word),
      });
    return list;
  }

  return {
    get,
    subscribe,
    renew: () => set({ ...CLEAN, etymology: savedEtymology() }),
    eligible,
    headword,
    menuLabel: () => `web.explore.${inputType()}`,
    gateOf,
    actions,
    open,
    close: () => set({ panel: null }),
    foldEtymology: () => set({ etymologyOpen: false }),
    setQuestion: (question) => set({ question }),
    setClarifyText: (clarifyText) => set({ clarifyText }),
    loadEtymology,
    ask,
    clarify,
  };
}
