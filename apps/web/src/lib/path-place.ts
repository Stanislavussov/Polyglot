import { ref, shallowRef } from "vue";
import { keptToday } from "../platform/kept-today";
import type { PathPlace } from "./path-stage";

const stored = keptToday<PathPlace>("web.path.place");
// For what is on the screen; the storage knows when the day is over.
const changed = ref(0);

/** Where this device was last on today's plan of this language: the way back leads there, not to the first open stage. */
export function placeIn(lang: string): PathPlace | null {
  void changed.value;
  const place = stored.read();
  return place?.lang === lang ? place : null;
}

export function rememberPlace(place: PathPlace): void {
  stored.write(place);
  changed.value++;
}

/** What comes after this page on the day's plan. `PathBar`, which follows the plan over the site, says it to the page. */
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

export const pathNext = shallowRef<PathNext | null>(null);
/** The page shows `pathNext` itself, so the bar steps aside: one way on, not two. */
export const nextOnPage = ref(false);
