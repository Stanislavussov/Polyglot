import { cardOnScreen } from "../lib/card-reveal";
import { withoutHiddenFields } from "../lib/card-template";
import { type ExploreNotice, exploreNotice } from "../lib/explore-notice";
import { lockedFeature } from "../lib/locked-feature";
import type { TranslateAnswer, TranslateResult } from "../lib/types";
import { type DemoWord, findDemoCard } from "../lib/welcome-steps";
import { type CardDetails, createCardDetails } from "./card-details";
import { type CardSave, createCardSave, wordKey } from "./card-save";
import { type CardTemplate, createCardTemplate } from "./card-template";
import { createStore, type Store } from "./store";
import type { createTranslate } from "./translate";
import type { ExploreSubject } from "./word-explore";

export interface WelcomeDemoState {
  /** Kept as the learner leaves them: coming back to a word finds it saved and its parts loaded. */
  cards: TranslateResult[];
  shown: TranslateResult | null;
  preview: TranslateResult | null;
  seq: number;
  asked: string;
  busy: boolean;
  notice: ExploreNotice | null;
}

export interface WelcomeDemo extends Store<WelcomeDemoState> {
  saving: CardSave;
  details: CardDetails;
  template: CardTemplate;
  stop: () => void;
  card: () => TranslateResult | null;
  stale: () => boolean;
  isShown: (word: DemoWord) => boolean;
  subject: () => ExploreSubject | null;
  open: (word: DemoWord) => void;
  /** A word with no card ready, a synonym or another meaning: the live translator, in the same place. */
  ask: (word: string, sourceLang: string, choice?: TranslateAnswer) => Promise<void>;
  pickSense: (sense: string) => void;
  again: () => void;
  replace: (card: TranslateResult) => void;
}

/** The translator's own card over a few ready words, for whoever has just come. */
export function createWelcomeDemo(
  ports: Parameters<typeof createTranslate>[0],
  { words, prepared, onAsked }: { words: DemoWord[]; prepared: TranslateResult[]; onAsked: () => void },
): WelcomeDemo {
  const { api, offers, settings } = ports;
  const { get, set, subscribe } = createStore<WelcomeDemoState>({
    cards: prepared,
    shown: null,
    preview: null,
    seq: 0,
    asked: "",
    busy: false,
    notice: null,
  });
  let inFlight: AbortController | null = null;

  const same = (one: TranslateResult) => (other: TranslateResult) => wordKey(other) === wordKey(one);
  const template = createCardTemplate(ports);
  const details = createCardDetails(ports, {
    current: () => (get().busy ? null : get().shown),
    cardKey: () => get().seq,
    onLoaded: keep,
    onExpired: again,
  });
  const saving = createCardSave(ports, {
    current: () => get().shown,
    onChanged(card, savedEntryId) {
      const { cards, shown } = get();
      const mark = (one: TranslateResult) => (same(card)(one) ? { ...one, savedEntryId } : one);
      set({ cards: cards.map(mark), shown: shown && mark(shown) });
    },
    onExpired: again,
  });

  const onScreen = () => {
    const { busy, shown, preview } = get();
    return busy ? cardOnScreen(shown, preview) : { card: shown, stale: false };
  };
  function card(): TranslateResult | null {
    const current = onScreen().card;
    const { fields } = template.get();
    return current && fields ? withoutHiddenFields(current, fields) : current;
  }

  function keep(fresh: TranslateResult): void {
    const { cards } = get();
    const known = cards.some(same(fresh));
    set({
      cards: known ? cards.map((one) => (same(fresh)(one) ? fresh : one)) : [...cards, fresh],
      shown: fresh,
    });
  }

  function newCard(): void {
    set({ seq: get().seq + 1 });
    template.cardShown(true);
  }

  function show(fresh: TranslateResult): void {
    saving.reset(fresh);
    keep(fresh);
    newCard();
  }

  function drop(): void {
    inFlight?.abort();
    inFlight = null;
    set({ busy: false, notice: null });
  }

  function open(word: DemoWord): void {
    const ready = findDemoCard(get().cards, word);
    if (!ready) return void ask(word.word, word.lang);
    drop();
    set({ shown: ready });
    newCard();
  }

  async function ask(word: string, sourceLang: string, choice: TranslateAnswer = {}): Promise<void> {
    drop();
    const controller = new AbortController();
    inFlight = controller;
    set({ busy: true, asked: word, preview: null });
    onAsked();
    const once = settings.isOwnLanguage(sourceLang) ? {} : { once: true };
    const onPreview = (preview: TranslateResult): void => {
      if (inFlight === controller) set({ preview });
    };
    try {
      const fresh = await api.translateProgressive(
        word,
        { sourceLang, ...once, ...choice },
        onPreview,
        controller.signal,
      );
      if (inFlight === controller) show(fresh);
    } catch (error) {
      if (inFlight !== controller) return;
      const locked = lockedFeature(error);
      if (locked) offers.show(locked);
      else set({ notice: exploreNotice(error) });
    } finally {
      if (inFlight === controller) {
        inFlight = null;
        set({ busy: false });
      }
    }
  }

  function again(): void {
    const { shown } = get();
    if (shown) void ask(shown.original, shown.sourceLang);
  }

  void saving.loadDictionaries();
  const [first] = words;
  if (first) open(first);

  return {
    get,
    subscribe,
    saving,
    details,
    template,
    stop: () => inFlight?.abort(),
    card,
    stale: () => onScreen().stale,
    isShown(word) {
      const { busy, asked, shown } = get();
      return busy ? asked === word.word : shown !== null && findDemoCard([shown], word) !== null;
    },
    subject() {
      const current = card();
      return current && !get().busy ? { kind: "card", card: current, key: `demo:${get().seq}` } : null;
    },
    open,
    ask,
    pickSense(sense) {
      const { shown } = get();
      if (shown) void ask(shown.original, shown.sourceLang, { sense });
    },
    again,
    replace(fresh) {
      const { busy, shown } = get();
      if (!busy && shown && same(fresh)(shown)) show(fresh);
    },
  };
}
