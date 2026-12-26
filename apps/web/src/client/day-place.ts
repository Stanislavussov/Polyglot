import type { PathPlace } from "../lib/path-stage";
import type { TodayStorage } from "./ports";
import { createStore, type Store } from "./store";

const KEY = "web.path.place";

/** What comes after this page on the day's plan. The bar, which follows the plan over the site, says it to the page. */
export interface PathNext {
  /** Of which stage it speaks. A page just opened may still see what was said to the one before it. */
  after: PathPlace["task"] | null;
  label: string;
  title: string;
  href: string;
  /** How many words the stage of this page still asks for. */
  left: number;
  /** The last answer given is counted in it. Until then it would say one thing and a moment later another. */
  settled: boolean;
}

export interface DayPlace
  extends Store<{
    next: PathNext | null;
    /** The page shows `next` itself, so the bar steps aside: one way on, not two. */
    onPage: boolean;
    /** The storage knows when the day is over; this only tells that something new is in it. */
    changed: number;
  }> {
  /** Where this device was last on today's plan of this language: the way back leads there, not to the first open stage. */
  of: (lang: string) => PathPlace | null;
  remember: (place: PathPlace) => void;
  lead: (next: PathNext | null) => void;
  takeOver: (onPage: boolean) => void;
}

export function createDayPlace({ today }: { today: TodayStorage }): DayPlace {
  const { get, set, subscribe } = createStore<ReturnType<DayPlace["get"]>>({ next: null, onPage: false, changed: 0 });
  return {
    get,
    subscribe,
    of(lang) {
      void get().changed;
      const place = today.read<PathPlace>(KEY);
      return place?.lang === lang ? place : null;
    },
    remember(place) {
      today.write(KEY, place);
      set({ changed: get().changed + 1 });
    },
    lead: (next) => set({ next }),
    takeOver: (onPage) => set({ onPage }),
  };
}
