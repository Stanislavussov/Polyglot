import { nextStage, PATH_LANG_KEY, pathSkills, skillAfter, stageHref } from "../lib/path-stage";
import type { PathLanguage, PathPatch, PathPlan, PathSkill } from "../lib/types";
import type { Access } from "./access";
import type { DayPlace } from "./day-place";
import type { FirstSteps } from "./first-steps";
import type { Freshness } from "./freshness";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createPlans, type Plans, type PlansPorts } from "./plans";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";
import type { StudyWay } from "./study-way";

/** The skill whose scene is open, as the address says it. */
interface ScenePlace {
  lang: string;
  id: string;
}

export interface OpenScene {
  lang: string;
  plan: PathPlan;
  skill: PathSkill;
  /** The skill to go on to; null: this was the last one still open. */
  next: PathSkill | null;
  /** What the day still asks for besides a scene; null: the day is done, and another scene is only offered. */
  left: { href: string; title: string } | null;
}

export interface PathState {
  /** The language whose level is being found. */
  testing: string | null;
  /** The level was found a moment ago. */
  arrived: boolean;
  topicsOpen: boolean;
  saving: boolean;
  chosen: string | null;
  opened: ScenePlace | null;
}

export interface PathOptions {
  /** One of the first steps, over the page the learner is on. */
  inSheet?: boolean;
  /** Another screen of the way in is shown; `heading`: the id of its heading, or none for the page itself. */
  onTurn: (heading?: string) => unknown;
  onDone: () => void;
}

export interface PathScreen extends Store<PathState> {
  plans: Plans;
  /** The plan is being tried out by a few; what was done is for everyone. */
  offered: () => boolean;
  free: () => boolean;
  /** Whoever studies freely finds the way back here; the others are asked once. A plan in use is an answer too. */
  asking: () => boolean;
  current: () => PathLanguage | null;
  /** Null for an address with no such skill in it: that is the Path itself. */
  scene: () => OpenScene | null;
  /** Chosen, with the level of this language still to be found. */
  settingOut: () => boolean;
  /** Who the learner is may come after the page; until then nobody knows whether there is a plan above the figures. */
  settled: () => boolean;
  stop: () => void;
  choose: (lang: string) => void;
  open: (place: ScenePlace | null) => void;
  /** The learner says that the skill is theirs, or takes that back. */
  tick: (done: boolean) => void;
  begun: () => void;
  played: () => void;
  /** A game is a part of the day like the others and sets its plan going. */
  setOut: () => void;
  test: () => void;
  leaveTest: () => void;
  tested: () => Promise<void>;
  begin: () => Promise<void>;
  openTopics: () => void;
  /** After the level: the topics when there are none yet, else the plan. */
  goOn: () => void;
  openPlan: () => void;
  decide: (on: boolean) => void;
  save: (patch: PathPatch) => void;
}

export function createPath(
  ports: PlansPorts & {
    access: Pick<Access, "of">;
    dayPlace: Pick<DayPlace, "remember">;
    firstSteps: Pick<FirstSteps, "mark">;
    freshness: Freshness;
    language: Pick<Language, "t">;
    learner: Pick<Learner, "get" | "subscribe" | "change">;
    storage: DeviceStorage;
    studyWay: Pick<StudyWay, "choosePath" | "topics">;
  },
  { inSheet = false, onTurn, onDone }: PathOptions,
): PathScreen {
  const { access, dayPlace, firstSteps, freshness, language, learner, storage, studyWay } = ports;
  const plans = createPlans(ports);
  const { get, set, subscribe } = createStore<PathState>({
    testing: null,
    arrived: false,
    topicsOpen: false,
    saving: false,
    chosen: storage.get(PATH_LANG_KEY),
    opened: null,
  });

  const offered = () => access.of("path") === "ok";
  const free = () => learner.get().me?.learnsByPath === false;
  function asking(): boolean {
    const { me } = learner.get();
    if (!offered() || !me) return false;
    if (typeof me.learnsByPath === "boolean") return free();
    if (inSheet && me.firstSteps?.planBegun === false) return true;
    const { languages } = plans.get();
    return languages !== null && languages.length > 0 && !languages.some(({ plan }) => plan);
  }
  function current(): PathLanguage | null {
    const { languages } = plans.get();
    const { chosen } = get();
    return languages?.find(({ lang }) => lang === chosen) ?? languages?.[0] ?? null;
  }

  function scene(): OpenScene | null {
    const { opened } = get();
    const plan = opened && offered() && plans.get().languages?.find(({ lang }) => lang === opened.lang)?.plan;
    const skill = plan && pathSkills(plan).find(({ id }) => id === opened.id);
    if (!plan || !skill) return null;
    const { lang } = opened;
    const task = nextStage(plan, "practice");
    const title = task && language.t(`web.path.task.${task.id}`, { count: task.count, target: task.target });
    const left = task && title !== null ? { href: stageHref(lang, plan, task.id), title } : null;
    return { lang, plan, skill, next: skillAfter(plan, skill.id), left };
  }

  function choose(lang: string): void {
    set({ chosen: lang });
    storage.set(PATH_LANG_KEY, lang);
  }

  /** A part of the day sets its plan going. Over other pages the bar does it. */
  function setOut(day: Pick<PathLanguage, "lang" | "plan"> | null): void {
    if (!day?.plan || day.plan.started) return;
    firstSteps.mark("planBegun");
    void plans.save({ lang: day.lang, started: true });
  }

  /** Read first, then swap: the old card must not flash between the last question and the result. */
  async function show(lang: string): Promise<void> {
    await plans.levelFound();
    choose(lang);
    set({ testing: null, arrived: true });
    await onTurn("path-level");
  }

  function openTopics(): void {
    set({ topicsOpen: true });
    void onTurn("path-topics");
  }
  function openPlan(): void {
    set({ arrived: false, topicsOpen: false });
    void onTurn("path-today");
  }

  // Once an opening: were the answer to say again that it is time, nobody may be asked in a circle.
  const advised = new Set<string>();
  let wanted = false;
  function follow(): void {
    const now = offered() && !asking();
    if (now !== wanted) {
      wanted = now;
      if (now && !plans.get().languages) void plans.load();
    }
    const day = current();
    if (!day?.plan?.adviceDue || inSheet || advised.has(day.lang)) return;
    advised.add(day.lang);
    void plans.askAdvice(day.lang);
  }
  const following = freshness.keep(plans.refresh);
  const ends = [learner.subscribe(follow), plans.subscribe(follow), subscribe(follow), following.stop];
  follow();

  return {
    get,
    subscribe,
    plans,
    offered,
    free,
    asking,
    current,
    scene,
    settingOut: () => offered() && !asking() && current() !== null && !current()?.plan,
    settled() {
      const { languages, failed } = plans.get();
      return learner.get().me !== null && (!offered() || asking() || languages !== null || failed);
    },
    stop() {
      for (const end of ends) end();
    },
    choose,
    open(opened) {
      set({ opened });
      if (opened) choose(opened.lang);
    },
    tick(done) {
      const now = scene();
      if (now) void plans.save({ lang: now.lang, skill: { id: now.skill.id, done } });
    },
    begun() {
      const now = scene();
      if (!now) return;
      // Coming back leads to the scene that was begun, not to the first open one.
      dayPlace.remember({ lang: now.lang, task: "practice", skill: now.skill.id });
      setOut(now);
    },
    played() {
      const now = scene();
      if (now) void plans.save({ lang: now.lang, skill: { id: now.skill.id, done: true }, practicedToday: true });
    },
    setOut: () => setOut(current()),
    test: () => set({ testing: current()?.lang ?? null }),
    leaveTest: () => set({ testing: null }),
    async tested() {
      const { testing } = get();
      if (testing) await show(testing);
    },
    async begin() {
      const lang = current()?.lang;
      if (!lang) return;
      set({ saving: true });
      if (await plans.beginner(lang)) await show(lang);
      set({ saving: false });
    },
    openTopics,
    goOn: () => (studyWay.topics().length > 0 ? openPlan() : openTopics()),
    openPlan,
    decide(on) {
      void studyWay.choosePath(on);
      if (!on && inSheet) onDone();
      else void onTurn();
    },
    save: (patch) => void plans.save(patch),
  };
}
