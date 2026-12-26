import { isApiError, type UsedUp, usedUp } from "../lib/api-error";
import type { LangOption, PickedSet, PickItem, PickPreset, PickSource } from "../lib/learn-types";
import { skillOfDay } from "../lib/path-stage";
import type { SaveState } from "../lib/save-button";
import { dealt } from "../lib/topic-deal";
import type { PathSkill } from "../lib/types";
import type { Api } from "./api";
import type { DayPlace } from "./day-place";
import type { FirstSteps } from "./first-steps";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import type { Learner } from "./learner";
import type { TodayStorage } from "./ports";
import type { Practice } from "./practice";
import type { Queue } from "./queue";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";
import type { StudyWay } from "./study-way";
import type { Toasts } from "./toasts";

export interface WordPickerState {
  loading: boolean;
  noLanguage: boolean;
  presets: readonly PickPreset[];
  lang: string | undefined;
  set: PickedSet | null;
  busy: boolean;
  empty: boolean;
  savingIds: ReadonlySet<number>;
  /** Removed from the dictionary while on screen: the item keeps its entry, so Save restores it. */
  removedIds: ReadonlySet<number>;
  limit: UsedUp | null;
  errorKey: string | null;
  /** Which handful of topics is on the table. */
  deal: number;
  opened: PickSource | null;
  /** On a short route the words are those of the day's step: said in its scene the same day, they stay. */
  daySkill: PathSkill | null;
  /** Nothing new was left in these a moment ago: asked again, they would cost a try and give the same. */
  usedUp: readonly string[];
  othersAsked: boolean;
}

export function pickLanguages({ presets }: WordPickerState): LangOption[] {
  const seen = new Map<string, LangOption>();
  for (const { langs } of presets)
    for (const option of langs) if (!seen.has(option.code)) seen.set(option.code, option);
  return [...seen.values()];
}
export const presetsShown = ({ presets, lang }: WordPickerState) =>
  presets.filter((preset) => preset.langs.some(({ code }) => code === lang));
export const presetsOffered = (state: WordPickerState) => dealt(presetsShown(state), state.deal);
export function openedSlug({ opened, presets }: WordPickerState): string | undefined {
  if (!opened || "skill" in opened) return undefined;
  return "topic" in opened ? opened.topic : presets.find(({ id }) => id === opened.presetId)?.slug;
}
export function pickSaveState({ removedIds }: WordPickerState, item: PickItem): SaveState {
  if (removedIds.has(item.id)) return "removed";
  return item.saved ? "saved" : "unsaved";
}
export const allPicksSaved = (state: WordPickerState) =>
  state.set?.items.every((item) => pickSaveState(state, item) === "saved") ?? false;

export interface WordPicker extends Store<WordPickerState> {
  start: () => Promise<void>;
  /** The learner's own topics, the one of the day first. */
  ownTopics: () => string[];
  /** The step of the day, while it still has words. */
  ofToday: () => PathSkill | null;
  /** On the day's plan the learner's own topics come alone, the rest at a tap: one thing to choose from, not two. */
  allTopics: () => boolean;
  /** What the button of the day's stage does now. The plan counts the words, so it also says when there are enough. */
  step: () => "next" | "more" | "save";
  chooseLang: (lang: string | undefined) => void;
  askOthers: () => void;
  dealTopics: () => void;
  leaveSet: () => void;
  pick: (about: PickSource) => Promise<void>;
  /** More words on the same topic. */
  more: () => void;
  save: (item: PickItem) => Promise<void>;
  remove: (item: PickItem) => Promise<void>;
  restore: (item: PickItem) => Promise<void>;
  saveAll: () => Promise<void>;
}

/** Left half-way, the stage opens on the same words: to pick them anew would cost another try. */
interface Kept {
  lang: string;
  set: PickedSet;
  opened: PickSource | null;
  removed: number[];
}
const KEPT_KEY = "web.path.picked";

/** Words by topic. `stage`: opened as a stage of the day, for the language of that plan. */
export function createWordPicker(
  ports: {
    api: Pick<Api, "path" | "removeEntry" | "restoreEntry">;
    dayPlace: Pick<DayPlace, "get" | "of">;
    firstSteps: Pick<FirstSteps, "mark">;
    language: Pick<Language, "t">;
    learnApi: Pick<LearnApi, "pickPresets" | "pickSet" | "pickSave" | "pickSaveAll">;
    learner: Pick<Learner, "load">;
    planQueue: Pick<Queue, "settled">;
    practice: Pick<Practice, "step">;
    settings: Pick<SettingsScreen, "get">;
    studyWay: Pick<StudyWay, "topicsFrom">;
    toasts: Pick<Toasts, "done">;
    today: TodayStorage;
  },
  { stage }: { stage: { lang: string } | null },
): WordPicker {
  const {
    api,
    dayPlace,
    firstSteps,
    language,
    learnApi,
    learner,
    planQueue,
    practice,
    settings,
    studyWay,
    toasts,
    today,
  } = ports;
  const before = stage && today.read<Kept>(KEPT_KEY);
  const kept = before?.lang === stage?.lang ? before : null;
  const { get, set, subscribe } = createStore<WordPickerState>({
    loading: true,
    noLanguage: false,
    presets: [],
    lang: stage?.lang,
    set: kept?.set ?? null,
    busy: false,
    empty: false,
    savingIds: new Set(),
    removedIds: new Set(kept?.removed),
    limit: null,
    errorKey: null,
    deal: 0,
    opened: kept?.opened ?? null,
    daySkill: null,
    usedUp: [],
    othersAsked: false,
  });

  if (stage) {
    let { set: shown, removedIds: gone } = get();
    subscribe(() => {
      const { set: picked, removedIds, opened } = get();
      if (picked === shown && removedIds === gone) return;
      [shown, gone] = [picked, removedIds];
      today.write(KEPT_KEY, picked && { lang: stage.lang, set: picked, opened, removed: [...removedIds] });
    });
  }

  const ownTopics = () => studyWay.topicsFrom().filter((topic) => !get().usedUp.includes(topic));
  function ofToday(): PathSkill | null {
    const { daySkill, usedUp } = get();
    return daySkill && !usedUp.includes(daySkill.id) ? daySkill : null;
  }

  function chooseLang(lang: string | undefined): void {
    if (lang !== get().lang) set({ lang, deal: 0 });
  }
  function keepLangValid(): void {
    // Another language than the plan's would be worse than no ready-made topics in this one.
    if (stage && settings.get().settings?.learningLangs.includes(stage.lang)) return;
    const langs = pickLanguages(get());
    if (!langs.some(({ code }) => code === get().lang)) chooseLang(langs[0]?.code);
  }
  const dealTopics = () => set({ deal: get().deal + 1 });

  async function pick(about: PickSource): Promise<void> {
    const code = get().set?.run.lang.code ?? get().lang;
    if (!code) return;
    set({ opened: about, busy: true, limit: null, errorKey: null });
    practice.step("pick", "started");
    try {
      const outcome = await learnApi.pickSet(about, code);
      if (outcome.status === "empty") {
        const { usedUp } = get();
        const emptied = "presetId" in about ? usedUp : [...usedUp, "topic" in about ? about.topic : about.skill];
        set({ empty: true, usedUp: emptied, set: null, presets: outcome.others, deal: 0 });
        keepLangValid();
        return;
      }
      const { audio, run, items } = outcome;
      set({ empty: false, set: { audio, run, items } });
      practice.step("pick", "finished");
      firstSteps.mark("picked");
    } catch (error) {
      const limit = usedUp(error);
      if (limit) set({ limit });
      else {
        const gone = isApiError(error) && error.code === "preset_gone";
        set({ errorKey: gone ? "web.learn.pick.presetGone" : "web.learn.pick.failed" });
      }
    } finally {
      set({ busy: false });
    }
  }

  function toggled(ids: ReadonlySet<number>, id: number, on: boolean): Set<number> {
    const next = new Set(ids);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  }
  function change(changed: (item: PickItem) => PickItem): void {
    const now = get().set;
    if (now) set({ set: { ...now, items: now.items.map(changed) } });
  }

  /** Same as the translate card: one button that turns into its opposite, and a toast after every change. */
  async function withPending(item: PickItem, failed: string, action: () => Promise<string>): Promise<void> {
    if (get().savingIds.has(item.id)) return;
    set({ savingIds: toggled(get().savingIds, item.id, true), errorKey: null });
    try {
      toasts.done(language.t(await action()));
    } catch {
      set({ errorKey: failed });
    } finally {
      set({ savingIds: toggled(get().savingIds, item.id, false) });
    }
  }

  async function setSaved(item: PickItem, saved: boolean): Promise<void> {
    const { entryId } = item;
    if (entryId === null) return;
    await withPending(item, "web.common.error", async () => {
      await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
      set({ removedIds: toggled(get().removedIds, item.id, !saved) });
      return saved ? "web.translate.savedToDictionary" : "web.translate.removed";
    });
  }

  /** Null on the Ascent itself, and when the plan cannot be read: the topics are offered then. */
  async function stepOfDay(lang: string): Promise<PathSkill | null> {
    await planQueue.settled();
    const plan = await api.path().then(
      ({ languages }) => languages.find((item) => item.lang === lang)?.plan,
      () => null,
    );
    return plan?.short ? skillOfDay(plan, dayPlace.of(lang)?.skill) : null;
  }

  return {
    get,
    subscribe,
    async start() {
      try {
        // With the learner's own topics, which stand above: arriving later, they would push the list down.
        const [listing, daySkill] = await Promise.all([
          learnApi.pickPresets(),
          stage && stepOfDay(stage.lang),
          learner.load(),
        ]);
        set({ daySkill, presets: listing.presets, noLanguage: listing.noLanguage });
        keepLangValid();
      } catch {
        set({ errorKey: "web.common.error" });
      } finally {
        set({ loading: false });
      }
    },
    ownTopics,
    ofToday,
    allTopics: () => !stage || get().othersAsked || (!ofToday() && ownTopics().length === 0),
    step() {
      const { next } = dayPlace.get();
      const plan = next?.after === "words" ? next : null;
      if (plan && plan.left <= 0) return "next";
      return allPicksSaved(get()) && plan?.settled ? "more" : "save";
    },
    chooseLang,
    askOthers: () => set({ othersAsked: true }),
    dealTopics,
    // Back from a set, the learner asked for other topics: not the six they just chose from.
    leaveSet() {
      set({ set: null });
      dealTopics();
    },
    pick,
    more() {
      const { opened } = get();
      if (opened) void pick(opened);
    },
    save: (item) =>
      withPending(item, "web.learn.pick.stale", async () => {
        const { entryId } = await learnApi.pickSave(item.id);
        change((other) => (other.id === item.id ? { ...other, entryId, saved: true } : other));
        practice.step("pick", "saved");
        return "web.translate.savedToDictionary";
      }),
    remove: (item) => setSaved(item, false),
    restore: (item) => setSaved(item, true),
    async saveAll() {
      const { set: current, removedIds } = get();
      if (!current) return;
      try {
        const removed = current.items.filter(({ id }) => removedIds.has(id));
        const { entries } = await learnApi.pickSaveAll(current.run.id);
        await Promise.all(removed.flatMap(({ entryId }) => (entryId === null ? [] : [api.restoreEntry(entryId)])));
        change((item) => ({
          ...item,
          saved: true,
          entryId: entries.find(({ itemId }) => itemId === item.id)?.entryId ?? item.entryId,
        }));
        set({ removedIds: new Set() });
        practice.step("pick", "saved");
        toasts.done(language.t("web.translate.savedToDictionary"));
      } catch {
        set({ errorKey: "web.learn.pick.stale" });
      }
    },
  };
}
