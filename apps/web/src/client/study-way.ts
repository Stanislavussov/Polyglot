import { cleanTopics, isLearningTopicId, topicOfDay } from "@polyglot/core/learning-topics";
import { PAGE_TITLE } from "../lib/pages";
import type { Me, PageName } from "../lib/types";
import type { Access } from "./access";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import type { TodayStorage } from "./ports";
import { createQueue } from "./queue";
import type { Toasts } from "./toasts";

/** Up to the goal, a few days with an end in sight, or no plan at all. A short route is a stretch of the Ascent, kept with its plan. */
export type Way = "ascent" | "short" | "free";

const SHORT_KEY = "web.path.short";

/** How the learner studies: by a plan or without one, and about what. A choice shows at once; taken back with a message when it could not be stored. */
export interface StudyWay {
  /** The whole Ascent is open to this learner; a few try it out. */
  hasAscent: () => boolean;
  hasShortRoute: () => boolean;
  /** One way or the other there is a plan to study by. */
  hasPlan: () => boolean;
  /**
   * They study by a plan. Whoever has the Ascent does until they choose otherwise; a short route alone is for everyone, so
   * nobody is taken along before they set out on one.
   */
  followsPath: () => boolean;
  /** What the plan's page is called: a learner without the Ascent never reads of it. A text key, as the next one. */
  pathTitle: () => string;
  pageTitle: (page: PageName) => string;
  /**
   * A short route was chosen and its length was not. The level may have to be found in between: a reload does not lose the
   * choice.
   */
  shortBegun: () => boolean;
  keepShort: (begun: boolean) => void;
  choosePath: (on: boolean) => Promise<void>;
  /** What the learner wants to get better at. It goes with the Path: without it nothing is picked by topic. */
  topics: () => readonly string[];
  /** The one of the day first. */
  topicsFrom: (now?: Date) => string[];
  chooseTopics: (wanted: readonly string[]) => Promise<void>;
  topicName: (topic: string) => string;
}

export function createStudyWay(ports: {
  access: Pick<Access, "of">;
  api: Pick<Api, "choosePath" | "saveTopics">;
  language: Pick<Language, "t">;
  learner: Pick<Learner, "get" | "change" | "refresh">;
  toasts: Pick<Toasts, "done">;
  today: TodayStorage;
}): StudyWay {
  const { access, api, language, learner, toasts, today } = ports;

  function keeper() {
    const queue = createQueue();
    let latest = 0;
    return (shown: Partial<Me>, before: Partial<Me>, send: () => Promise<unknown>, kept?: () => Promise<unknown>) => {
      const { me } = learner.get();
      if (!me) return Promise.resolve();
      learner.change({ ...me, ...shown });
      const turn = ++latest;
      return queue.add(async () => {
        try {
          await send();
        } catch {
          if (turn !== latest) return;
          const now = learner.get().me;
          if (now) learner.change({ ...now, ...before });
          toasts.done(language.t("web.common.error"));
          return;
        }
        if (turn === latest) await kept?.();
      });
    };
  }
  const keepWay = keeper();
  const keepTopics = keeper();

  const hasAscent = () => access.of("path") === "ok";
  const hasShortRoute = () => access.of("shortRoute") === "ok";
  function followsPath(): boolean {
    const chosen = learner.get().me?.learnsByPath;
    return hasAscent() ? chosen !== false : hasShortRoute() && chosen === true;
  }
  const pathTitle = () => (hasAscent() ? "web.learn.hub.path.title" : "web.short.title");
  const topics = () => (followsPath() ? (learner.get().me?.learningTopics ?? []) : []);

  return {
    hasAscent,
    hasShortRoute,
    hasPlan: () => hasAscent() || hasShortRoute(),
    followsPath,
    pathTitle,
    pageTitle: (page) => (page === "path" ? pathTitle() : PAGE_TITLE[page]),
    shortBegun: () => today.read(SHORT_KEY) === true,
    keepShort: (begun) => today.write(SHORT_KEY, begun ? true : null),
    topics,
    topicsFrom(now = new Date()) {
      const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => `${part}`.padStart(2, "0"))
        .join("-");
      const mine = topics();
      const first = topicOfDay(mine, day);
      return first ? [first, ...mine.filter((topic) => topic !== first)] : [];
    },
    topicName: (topic) => (isLearningTopicId(topic) ? language.t(`web.path.topic.${topic}`) : topic),
    choosePath(on) {
      const { me } = learner.get();
      if (!me) return Promise.resolve();
      const { learnsByPath, offersLevelTest, firstSteps } = me;
      const shown = {
        learnsByPath: on,
        // The level is found for the Path: without it nothing asks for the test.
        offersLevelTest: on && offersLevelTest,
        firstSteps: firstSteps && { ...firstSteps, planBegun: true, levelTested: on ? firstSteps.levelTested : null },
      };
      // Whether the level is still to be found only the server knows.
      return keepWay(shown, { learnsByPath, offersLevelTest, firstSteps }, () => api.choosePath(on), learner.refresh);
    },
    chooseTopics(wanted) {
      const learningTopics = cleanTopics(wanted);
      const before = learner.get().me?.learningTopics;
      return keepTopics({ learningTopics }, { learningTopics: before }, () => api.saveTopics(learningTopics));
    },
  };
}
