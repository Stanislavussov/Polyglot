import { isApiError } from "../lib/api-error";
import type { CardFrontFields, Rating, ReviewCard, ReviewState, WordStage } from "../lib/types";
import type { Api } from "./api";
import type { Clock, Haptics, ReviewDeck, TodayStorage } from "./ports";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

export const REVIEW_RATINGS = [
  { value: "again", label: "web.review.again" },
  { value: "hard", label: "web.review.hard" },
  { value: "good", label: "web.review.good" },
  { value: "easy", label: "web.review.easy" },
] as const satisfies readonly { value: Rating; label: string }[];

export const FRONT_FIELDS = ["hint", "synonyms", "example"] as const satisfies readonly (keyof CardFrontFields)[];

// On a phone the grades appear under the finger that pressed "Show answer": a double tap must not grade the word unread.
const DOUBLE_TAP_MS = 400;

/** The words a stage of the day showed already. */
const SHOWN_KEY = "web.path.cards";
interface Shown {
  lang?: string;
  task: string;
  seen: readonly number[];
}

export type ReviewApi = Pick<
  Api,
  "reviewNext" | "reviewCard" | "rate" | "removeEntry" | "restoreEntry" | "cardFront" | "setCardFront"
>;

export interface ReviewPorts {
  api: ReviewApi;
  haptics: Haptics;
  practice: Pick<Practice, "step">;
  clock: Clock;
  today: TodayStorage;
}

export interface ReviewOptions {
  /** "Review" on a dictionary's page asks for that dictionary's words only. */
  dictionary?: number;
  /** "Review this word" from the dictionary opens with that card. */
  entry?: number;
  /** Opened as a stage of the day's plan. `learn`: words saved and not recalled yet, before the ones that are due. */
  task?: string;
  /** Of the plan the stage or the day is of. */
  lang?: string;
  /** A day gone by on the Path, gone through again from its history: "2026-12-24". */
  day?: string;
}

export interface ReviewScreenState {
  /** What the server dealt last; null until the first answer. */
  dealt: ReviewState | null;
  /** Bumped per card, so the next one opens folded, with fresh speaker buttons. */
  cardSeq: number;
  revealed: boolean;
  busy: boolean;
  failed: boolean;
  /** The card is the word the learner asked for, not one of the deck. */
  picked: boolean;
  /** A text key. */
  notice: string | null;
  /** This visit's tally, the bot's Cards finish screen. */
  session: { cards: number; recalled: number; up: number };
  lastStageUp: { word: string; stage: WordStage } | null;
  /** The bot's fc:del / fc:undo: the word leaves the dictionary, the deck goes on, one tap brings it back. */
  removed: { entryId: number; word: string } | null;
  /** Words this session already showed: the server keeps no deck, so it needs them to move on and to end. */
  seen: readonly number[];
  /** The bot's card-settings toggles, on the card itself. */
  frontOpen: boolean;
  frontFields: CardFrontFields | null;
}

export type ReviewScreen = "failed" | "loading" | "empty" | "stageEnd" | "done" | "card";

/** Which of its pictures the screen shows. `onPlan`: a day's plan is under way, so the end of a deck leads on to it. `ofDay`: a day gone by is gone through. */
export function reviewScreen(
  state: ReviewScreenState,
  { task, onPlan, ofDay }: { task?: string; onPlan: boolean; ofDay: boolean },
): ReviewScreen {
  if (state.failed) return "failed";
  if (!state.dealt) return "loading";
  if (state.dealt.card) return "card";
  // Nothing shown yet and nothing to show: the learner has no words, so the way forward is saving one.
  if (state.seen.length === 0 && task !== "review" && !ofDay) return "empty";
  return !ofDay && (task || onPlan) ? "stageEnd" : "done";
}

/** An aid this word does not have would change nothing on the card. */
export function frontHas(card: ReviewCard | null, field: keyof CardFrontFields): boolean {
  return card?.front.available[field] ?? false;
}

export function speaks(card: ReviewCard | null, lang: string): boolean {
  return card?.audio.langs.includes(lang) ?? false;
}

export interface Review extends Store<ReviewScreenState> {
  start: () => Promise<void>;
  reveal: () => void;
  rate: (rating: Rating) => Promise<void>;
  /** A grade given with a finger: one that comes too soon after the answer opened is the second half of a double tap. */
  rateByTap: (rating: Rating) => void;
  remove: () => Promise<void>;
  undo: () => Promise<void>;
  retry: () => Promise<void>;
  anotherRound: () => Promise<void>;
  /** How many more words the day's plan wants from this stage. The first answer counts, later ones are ignored. */
  planWants: (left: number) => void;
  setFrontPanel: (open: boolean) => Promise<void>;
  setFrontField: (field: keyof CardFrontFields, enabled: boolean) => void;
  showNotice: (key: string) => void;
}

const isGone = (error: unknown): boolean => isApiError(error) && error.status === 404;

export function createReview(ports: ReviewPorts, { dictionary, entry, task, lang, day }: ReviewOptions = {}): Review {
  const { api, haptics, practice, clock, today } = ports;
  const learning = task === "learn";
  const deck: ReviewDeck = {
    dictionary,
    unlearnt: learning || undefined,
    learnt: task === "review" || undefined,
    lang,
    day,
  };

  // Left and opened again, a stage of the day goes on with the next card, not with those just answered.
  const kept = task ? today.read<Shown>(SHOWN_KEY) : null;
  const store = createStore<ReviewScreenState>({
    dealt: null,
    cardSeq: 0,
    revealed: false,
    busy: false,
    failed: false,
    picked: false,
    notice: null,
    session: { cards: 0, recalled: 0, up: 0 },
    lastStageUp: null,
    removed: null,
    seen: kept && kept.task === task && kept.lang === lang ? kept.seen : [],
    frontOpen: false,
    frontFields: null,
  });
  const { get, set } = store;
  const card = (): ReviewCard | null => get().dealt?.card ?? null;

  let revealedAt = 0;
  // A stage has no rounds: it goes on until the plan has its words. How many it wants is known once, then counted here,
  // so that the last answer ends it at once and not a request later.
  let wanted: number | null = null;
  let counted = 0;
  // Toggles save one after another, so a quick double change still lands in the order it was made.
  let frontSaves: Promise<void> = Promise.resolve();

  function setSeen(seen: readonly number[]): void {
    set({ seen });
    if (task) today.write<Shown>(SHOWN_KEY, { lang, task, seen });
  }

  function seenWith(entryId: number): readonly number[] {
    if (!get().seen.includes(entryId)) setSeen([...get().seen, entryId]);
    return get().seen;
  }

  /** The deck of a stage: closed once the plan has its words, dealt anew when it runs out before that. */
  async function onStage(next: ReviewState): Promise<ReviewState> {
    if (!task) return next;
    if (wanted !== null && wanted > 0 && counted >= wanted) return { ...next, card: null };
    if (next.card || get().seen.length === 0 || wanted === 0) return next;
    setSeen([]);
    return api.reviewNext([], deck);
  }

  async function show(next: Promise<ReviewState>): Promise<void> {
    set({ failed: false });
    try {
      const dealt = await onStage(await next);
      set({ dealt, revealed: false, notice: null, cardSeq: get().cardSeq + 1 });
    } catch {
      set({ failed: true });
    }
  }

  /** One thing at a time: a second press while the first is under way does nothing. */
  async function alone(action: () => Promise<void>): Promise<void> {
    if (get().busy) return;
    set({ busy: true });
    try {
      await action();
    } catch {
      set({ failed: true });
    } finally {
      set({ busy: false });
    }
  }

  function tally(word: string, rating: Rating, stageUp: WordStage | null): void {
    const { session } = get();
    if (session.cards === 0) practice.step("cards", "started");
    const recalled = rating === "good" || rating === "easy";
    // As the plan counts them: an old word is repeated by any answer, a new one is learnt once it is known.
    if (!learning || rating !== "again") counted++;
    set({
      session: {
        cards: session.cards + 1,
        recalled: session.recalled + (recalled ? 1 : 0),
        up: session.up + (stageUp ? 1 : 0),
      },
      lastStageUp: stageUp ? { word, stage: stageUp } : null,
    });
  }

  async function graded(current: ReviewCard, rating: Rating): Promise<ReviewState> {
    try {
      const next = await api.rate(current.entryId, rating, seenWith(current.entryId), deck);
      tally(current.front.headword, rating, next.stageUp ?? null);
      return next;
    } catch (error) {
      // The word was deleted elsewhere (e.g. in the bot): skip to the next card instead of failing.
      if (isGone(error)) return api.reviewNext(get().seen, deck);
      throw error;
    }
  }

  async function rate(rating: Rating): Promise<void> {
    const current = card();
    if (!current) return;
    await alone(async () => {
      set({ picked: false, removed: null });
      haptics.play("tap");
      await show(graded(current, rating));
      if (!get().failed && !card()) practice.step("cards", "finished");
    });
  }

  // A deleted or unreviewable word falls back to the deck.
  async function requestedCard(): Promise<ReviewState> {
    if (!entry) return api.reviewNext(get().seen, deck);
    try {
      return await api.reviewCard(entry);
    } catch (error) {
      if (isGone(error)) return api.reviewNext(get().seen, deck);
      throw error;
    }
  }

  async function saveFrontField(field: keyof CardFrontFields, enabled: boolean): Promise<void> {
    try {
      await api.setCardFront(field, enabled);
      const entryId = card()?.entryId;
      if (entryId == null) return;
      // Swap only the card data: the reveal and the open panel stay as the learner left them.
      const fresh = await api.reviewCard(entryId);
      const current = card();
      // A single-card fetch never carries `ahead`; keep the label so the card does not jump.
      if (current && fresh.card?.entryId === current.entryId)
        set({ dealt: { ...fresh, card: { ...fresh.card, ahead: current.ahead } } });
    } catch {
      const { frontFields } = get();
      set({
        frontFields: frontFields && { ...frontFields, [field]: !enabled },
        notice: "web.common.error",
      });
    }
  }

  return {
    get,
    subscribe: store.subscribe,
    async start() {
      await show(requestedCard());
      // Only the first card is the picked word; the card after a rating is the normal deck.
      set({ picked: Boolean(entry) && card() !== null });
    },
    reveal() {
      revealedAt = clock.now();
      set({ revealed: true });
    },
    rate,
    rateByTap(rating) {
      if (clock.now() - revealedAt >= DOUBLE_TAP_MS) void rate(rating);
    },
    async remove() {
      const current = card();
      if (!current) return;
      await alone(async () => {
        set({ picked: false });
        // A 404 means it was already removed elsewhere: it leaves the deck, with nothing to undo.
        const wasRemoved = await api.removeEntry(current.entryId).then(
          () => true,
          (error: unknown) => {
            if (isGone(error)) return false;
            throw error;
          },
        );
        set({ removed: wasRemoved ? { entryId: current.entryId, word: current.front.headword } : null });
        await show(api.reviewNext(seenWith(current.entryId), deck));
      });
    },
    async undo() {
      const last = get().removed;
      if (!last) return;
      await alone(async () => {
        await api.restoreEntry(last.entryId);
        set({ removed: null });
        await show(api.reviewCard(last.entryId));
      });
    },
    retry: () => alone(() => show(get().dealt ? api.reviewNext(get().seen, deck) : requestedCard())),
    anotherRound: () =>
      alone(async () => {
        setSeen([]);
        await show(api.reviewNext([], deck));
      }),
    planWants(left) {
      if (task && wanted === null) wanted = left + counted;
    },
    async setFrontPanel(open) {
      set({ frontOpen: open });
      if (!open || get().frontFields) return;
      try {
        set({ frontFields: await api.cardFront() });
      } catch {
        set({ frontOpen: false, notice: "web.common.error" });
      }
    },
    // Optimistic: the box flips at once and stays enabled. Disabling it for the round-trip made every
    // checkbox blink through the browser's disabled style (black on iOS) on each tap.
    setFrontField(field, enabled) {
      const { frontFields } = get();
      if (!card() || !frontFields) return;
      set({ frontFields: { ...frontFields, [field]: enabled } });
      frontSaves = frontSaves.then(() => saveFrontField(field, enabled));
    },
    showNotice: (key) => set({ notice: key }),
  };
}
