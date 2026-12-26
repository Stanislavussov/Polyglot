import type { RulesHome, RuleTopic } from "../lib/rules-types";
import type { LearnApi } from "./learn-api";
import type { Outbox } from "./outbox";
import { createStore, type Store } from "./store";
import type { StudySource } from "./study-run";

/** What is open: a lesson, a topic that came back, a topic of the reference, or the list. */
export interface RulesPlace {
  lesson?: string;
  back?: string;
  topic?: string;
}

export interface RulesState {
  place: RulesPlace;
  home: RulesHome | null;
  topic: RuleTopic | null;
  source: StudySource | null;
  loading: boolean;
  failed: boolean;
  /** Another one for every lesson opened, the same one opened again included. */
  run: number;
}

const GROUPS = ["verb", "noun", "sentence", "link"] as const;

export const topicGroups = ({ home }: RulesState) =>
  GROUPS.map((group) => ({ group, topics: home?.topics?.filter((item) => item.group === group) ?? [] })).filter(
    ({ topics }) => topics.length > 0,
  );

/** The lesson of this topic that is due; else its first one. */
export function lessonOfTopic({ topic, home }: RulesState): string | undefined {
  const ids = topic?.lessonIds ?? [];
  const next = home?.next?.lessonId;
  return next && ids.includes(next) ? next : ids[0];
}

/** The language of the lesson that is open. */
export const languageOfRun = ({ place }: RulesState) => (place.lesson ?? place.back ?? "").slice(0, 2);

export interface Rules extends Store<RulesState> {
  open: (place: RulesPlace) => void;
  load: () => Promise<void>;
  chooseLang: (code: string) => void;
  /** After one lesson the next one opens, without a stop at the list. */
  more: () => Promise<void>;
}

/** `onGo`: another place is to be opened; the page changes its address and calls `open`. */
export function createRules(
  ports: {
    learnApi: Pick<LearnApi, "rules" | "ruleTopic" | "ruleLesson" | "ruleReturn">;
    outbox: Pick<Outbox, "flush">;
  },
  { onGo }: { onGo: (place: RulesPlace) => void },
): Rules {
  const { learnApi, outbox } = ports;
  const { get, set, subscribe } = createStore<RulesState>({
    place: {},
    home: null,
    topic: null,
    source: null,
    loading: true,
    failed: false,
    run: 0,
  });
  let lang: string | undefined;
  let asked = 0;

  async function find({ lesson, back, topic }: RulesPlace): Promise<Partial<RulesState>> {
    if (lesson) return { source: { lesson: await learnApi.ruleLesson(lesson) } };
    if (back) return { source: { back: await learnApi.ruleReturn(back) } };
    if (topic) return { topic: await learnApi.ruleTopic(topic) };
    return { home: await learnApi.rules(lang) };
  }

  async function load(): Promise<void> {
    const mine = ++asked;
    set({ loading: true, failed: false, source: null, topic: null });
    try {
      // What was just done has to be there before the list is read again.
      await outbox.flush();
      const found = await find(get().place);
      if (mine === asked) set({ ...found, run: get().run + 1 });
    } catch {
      if (mine === asked) set({ failed: true });
    } finally {
      if (mine === asked) set({ loading: false });
    }
  }

  return {
    get,
    subscribe,
    load,
    open(place) {
      set({ place });
      void load();
    },
    chooseLang(code) {
      lang = code;
      void load();
    },
    async more() {
      lang = languageOfRun(get());
      set({ loading: true });
      try {
        await outbox.flush();
        const home = await learnApi.rules(lang);
        set({ home });
        onGo(home.next ? { lesson: home.next.lessonId } : {});
      } catch {
        onGo({});
      }
    },
  };
}
