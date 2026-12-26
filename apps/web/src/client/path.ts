import type { ShortPlanDays } from "@polyglot/core/short-plan";
import { nextStage, PATH_LANG_KEY, pathSkills, skillAfter, stageHref } from "../lib/path-stage";
import type { PathLanguage, PathPatch, PathPlan, PathSkill, ScenePlayed } from "../lib/types";
import type { ClimbTogether } from "./climb-together";
import type { DayPlace } from "./day-place";
import type { FirstSteps } from "./first-steps";
import type { Freshness } from "./freshness";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createPlans, type Plans, type PlansPorts } from "./plans";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";
import type { StudyWay, Way } from "./study-way";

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
  /** The learner thinks again how to study. */
  changing: boolean;
  /** A short route was chosen and its length was not. */
  shortOpen: boolean;
  saving: boolean;
  chosen: string | null;
  opened: ScenePlace | null;
  friendsRead: boolean;
}

export interface PathOptions {
  /** One of the first steps, over the page the learner is on. */
  inSheet?: boolean;
  /** Another screen of the way in is shown; `heading`: the id of its heading, or none for the page itself. */
  onTurn: (heading?: string) => unknown;
  onDone: () => void;
}

/**
 * The way in is one: how to study, where the learner stands, the level found with the goal and the pace, the topics, the
 * plan. A short route asks less: how to study, where the learner stands, for how many days. What is known already is not
 * asked again.
 */
export interface PathScreen extends Store<PathState> {
  plans: Plans;
  /** A plan of one kind or the other is open here; what was done is for everyone. */
  offered: () => boolean;
  free: () => boolean;
  /** Whoever studies freely finds the way back here; the others are asked once. A plan in use is an answer too. */
  asking: () => boolean;
  current: () => PathLanguage | null;
  /** The length of a short route is asked. Without the Ascent there is no plan but a route, so a language that has none is asked too. */
  pickingShort: () => boolean;
  /** The figures and rewards are here for whoever has no plan; with one they are a page away and the day stands alone. */
  showsDone: () => boolean;
  /** The friends' card stands in the middle of the plan: coming after it, it would push the rest down. */
  friendsKnown: () => boolean;
  /** Null for an address with no such skill in it: that is the Path itself. */
  scene: () => OpenScene | null;
  stop: () => void;
  choose: (lang: string) => void;
  open: (place: ScenePlace | null) => void;
  /** The learner says that the skill is theirs, or takes that back. */
  tick: (done: boolean) => void;
  begun: () => void;
  played: (result: ScenePlayed) => void;
  test: () => void;
  leaveTest: () => void;
  tested: () => Promise<void>;
  begin: () => Promise<void>;
  openTopics: () => void;
  /** After the level: the topics when there are none yet, else the plan. */
  goOn: () => void;
  openPlan: () => void;
  decide: (way: Way) => void;
  chooseWay: () => void;
  /** With the way they have. */
  stay: () => void;
  openShort: () => void;
  walk: (days: ShortPlanDays) => void;
  save: (patch: PathPatch) => void;
}

export function createPath(
  ports: PlansPorts & {
    climbTogether: Pick<ClimbTogether, "get" | "load" | "subscribe">;
    dayPlace: Pick<DayPlace, "remember">;
    firstSteps: Pick<FirstSteps, "mark">;
    freshness: Freshness;
    language: Pick<Language, "t">;
    learner: Pick<Learner, "get" | "subscribe" | "change">;
    storage: DeviceStorage;
    studyWay: Pick<StudyWay, "choosePath" | "hasAscent" | "hasPlan" | "keepShort" | "shortBegun" | "topics">;
  },
  { inSheet = false, onTurn, onDone }: PathOptions,
): PathScreen {
  const { climbTogether, dayPlace, firstSteps, freshness, language, learner, storage, studyWay } = ports;
  const plans = createPlans(ports);
  const { get, set, subscribe } = createStore<PathState>({
    testing: null,
    arrived: false,
    topicsOpen: false,
    changing: false,
    shortOpen: studyWay.shortBegun(),
    saving: false,
    chosen: storage.get(PATH_LANG_KEY),
    opened: null,
    friendsRead: inSheet || climbTogether.get().companions !== null,
  });

  const { hasAscent, hasPlan: offered } = studyWay;
  const free = () => learner.get().me?.learnsByPath === false;
  function asking(): boolean {
    const { me } = learner.get();
    if (!offered() || !me || get().shortOpen) return false;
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

  const pickingShort = () => get().shortOpen || (!hasAscent() && current()?.plan?.short === null);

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
    const short = pickingShort();
    set({ testing: null, arrived: !short });
    await onTurn(short ? "path-short" : "path-level");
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
  let climbing = false;
  function follow(): void {
    const now = offered() && !asking();
    if (now !== wanted) {
      wanted = now;
      if (now && !plans.get().languages) void plans.load();
    }
    // Friends climb the Ascent alone. Whether it is open may be known only after the plan has come.
    const climbs = hasAscent() && !asking() && !inSheet;
    if (climbs !== climbing) {
      climbing = climbs;
      if (climbs) void climbTogether.load().then(() => set({ friendsRead: true }));
    }
    const day = current();
    if (!day?.plan?.summariesDue.length || inSheet || advised.has(day.lang)) return;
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
    pickingShort,
    showsDone: () => learner.get().me !== null && !inSheet && (!offered() || (free() && !get().shortOpen)),
    friendsKnown: () => get().friendsRead || !hasAscent(),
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
    played(result) {
      const now = scene();
      if (!now) return;
      void plans.save({
        lang: now.lang,
        skill: { id: now.skill.id, done: true },
        practicedToday: true,
        scene: result,
      });
    },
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
    decide(way) {
      void studyWay.choosePath(way !== "free");
      const now = current();
      set({ changing: false, shortOpen: way === "short" });
      studyWay.keepShort(way === "short" && !now?.plan);
      if (way === "free" && inSheet) return onDone();
      // From a short route to the Ascent: its goal and pace were never asked.
      if (way === "ascent" && now?.plan?.short) {
        void plans.save({ lang: now.lang, short: null });
        set({ arrived: true });
      }
      void onTurn(way === "short" ? "path-short" : get().arrived ? "path-level" : undefined);
    },
    chooseWay() {
      set({ shortOpen: false, changing: true });
      void onTurn("path-choice");
    },
    stay() {
      set({ changing: false });
      void onTurn("path-today");
    },
    openShort() {
      set({ shortOpen: true });
      void onTurn("path-short");
    },
    walk(days) {
      // The route may be the first answer to how they study: a level found earlier skips the question.
      if (learner.get().me?.learnsByPath !== true) void studyWay.choosePath(true);
      const now = current();
      if (now) void plans.save({ lang: now.lang, short: days });
      set({ shortOpen: false });
      studyWay.keepShort(false);
      openPlan();
    },
    save: (patch) => void plans.save(patch),
  };
}
