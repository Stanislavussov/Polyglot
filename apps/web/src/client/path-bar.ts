import {
  type DayPart,
  type DayStage,
  dayParts,
  nextStage,
  PATH_LANG_KEY,
  type PathTask,
  planInUse,
  stageDue,
  stageHref,
  stageOfPage,
} from "../lib/path-stage";
import type { PageName, PathLanguage, PathPlan } from "../lib/types";
import type { DayPlace } from "./day-place";
import type { FirstSteps } from "./first-steps";
import type { Freshness } from "./freshness";
import type { Language } from "./language";
import { createPlans, type Plans, type PlansPorts } from "./plans";
import type { DeviceStorage, TodayStorage } from "./ports";
import { createStore, type Store } from "./store";
import type { StudyWay } from "./study-way";
import type { Toasts } from "./toasts";

const PATH = "/path/";
// The bar of a day under way stands from the first frame: coming with the answer, it would push the page's own buttons up.
// Under a new name when the shape of the plan changes: the old one would not draw.
const KNOWN_KEY = "web.pathBar.known.4";

/** `stage`: the address says the page was opened as a stage. Without it the bar goes by the page and by what is still to do. */
export interface BarPlace {
  page: PageName;
  stage: DayStage | null;
}

export interface PathBar extends Store<BarPlace & { read: boolean }> {
  plans: Plans;
  plan: () => PathPlan | null;
  shown: () => boolean;
  /** The stage this page is; null on a page that is none of the plan. */
  at: () => PathTask["id"] | null;
  /** The stage the bar speaks of. */
  here: () => PathTask | null;
  text: () => string;
  parts: () => DayPart[];
  nextTask: () => PathTask | null;
  next: () => { href: string; label: string; title: string };
  /** Another page: what was done on the way changes what is left. */
  turn: (place: BarPlace) => void;
  /** On every device, until Start is pressed again. */
  putAway: () => void;
  stop: () => void;
}

/** The day's plan over the whole site. */
export function createPathBar(
  ports: PlansPorts & {
    dayPlace: Pick<DayPlace, "get" | "subscribe" | "of" | "remember" | "lead">;
    firstSteps: Pick<FirstSteps, "mark">;
    freshness: Freshness;
    language: Pick<Language, "t">;
    storage: DeviceStorage;
    studyWay: Pick<StudyWay, "pathTitle">;
    toasts: Pick<Toasts, "done">;
    today: TodayStorage;
  },
  place: BarPlace,
): PathBar {
  const { dayPlace, firstSteps, freshness, language, storage, studyWay, toasts, today } = ports;
  const { t } = language;
  const plans = createPlans(ports, today.read<PathLanguage[]>(KNOWN_KEY));
  const { get, set, subscribe } = createStore({ ...place, read: false });

  function used() {
    const { languages } = plans.get();
    return languages && planInUse(languages, get().stage?.lang ?? storage.get(PATH_LANG_KEY));
  }
  const lang = () => get().stage?.lang ?? used()?.lang ?? "";
  function plan(): PathPlan | null {
    const now = used();
    return now && now.lang === lang() ? now.plan : null;
  }
  function due(): PathTask | null {
    const day = plan();
    return day && stageDue(day, dayPlace.of(lang()));
  }
  const shown = () => get().stage !== null || Boolean(plan()?.started && due());
  function at(): PathTask["id"] | null {
    const { stage, page } = get();
    const day = plan();
    return stage?.task ?? (day && stageOfPage(day, page));
  }
  function here(): PathTask | null {
    const task = at();
    return task ? (plan()?.tasks.find(({ id }) => id === task) ?? null) : due();
  }
  const taskText = ({ id, count, target }: PathTask) => t(`web.path.task.${id}`, { count, target });
  function nextTask(): PathTask | null {
    const day = plan();
    const task = at();
    return day && (task ? nextStage(day, task) : due());
  }
  function next() {
    const task = nextTask();
    const day = plan();
    if (!day || !task) return { href: PATH, label: t("web.path.open"), title: t("web.path.todayDone") };
    const href = stageHref(lang(), day, task.id, dayPlace.of(lang())?.skill);
    return { href, label: t(at() ? "web.rules.next" : "web.rules.goOn"), title: taskText(task) };
  }

  const following = freshness.keep(plans.refresh);
  // Told once: a save that failed would otherwise be tried without end.
  let told = false;
  let kept = plans.get().languages;
  let led: string | null = null;
  function follow(): void {
    const { languages } = plans.get();
    if (languages !== kept) {
      kept = languages;
      today.write(KNOWN_KEY, languages?.some(({ plan: day }) => day?.started) ? languages : null);
    }
    const { stage, read } = get();
    const day = plan();
    // A stage opened from the Path sets the day going.
    if (!told && stage && day && !day.started) {
      told = true;
      firstSteps.mark("planBegun");
      void plans.save({ lang: stage.lang, started: true });
      return;
    }
    // Not read yet is no reason to say there is no plan: the page waits for it.
    const nothing = !shown() || (!day && read);
    const task = here();
    const says = nothing
      ? null
      : {
          after: at(),
          ...next(),
          left: task ? task.target - task.count : 0,
          settled: day !== null && read && !following.get().behind,
        };
    const now = JSON.stringify(says);
    if (now === led) return;
    led = now;
    dayPlace.lead(says);
  }

  async function read(): Promise<void> {
    const { stage } = get();
    if (stage) dayPlace.remember({ lang: stage.lang, task: stage.task });
    set({ read: false });
    await plans.load();
    set({ read: true });
  }

  const ends = [plans, following, dayPlace, { subscribe }].map((store) => store.subscribe(follow));
  void read();
  follow();

  return {
    get,
    subscribe,
    plans,
    plan,
    shown,
    at,
    here,
    text() {
      const task = here();
      return task ? taskText(task) : t(studyWay.pathTitle());
    },
    parts() {
      const day = plan();
      return day ? dayParts(day) : [];
    },
    nextTask,
    next,
    turn({ page, stage }) {
      const before = get();
      set({ page, stage });
      if (page !== before.page || stage?.task !== before.stage?.task) void read();
    },
    putAway() {
      void plans.save({ lang: lang(), started: false }).then(() => {
        if (plans.get().failed) toasts.done(t("web.common.error"));
      });
    },
    stop() {
      for (const end of [...ends, following.stop]) end();
      dayPlace.lead(null);
    },
  };
}
